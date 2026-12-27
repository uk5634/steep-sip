const express = require('express');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const app = express();
const db = new DatabaseSync(process.env.DB_PATH || './payments.sqlite');
const key = process.env.RAZORPAY_KEY_ID?.trim();
const secret = process.env.RAZORPAY_KEY_SECRET?.trim();
const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
console.log('Razorpay configuration:', { keyMode: key?.startsWith('rzp_test_') ? 'test' : key?.startsWith('rzp_live_') ? 'live' : 'unknown', keyIdLength: key?.length, secretPresent: Boolean(secret) });
if (!key || !secret || !webhookSecret) throw new Error('Missing Razorpay configuration');
db.exec(`CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY, amount INTEGER NOT NULL, items TEXT NOT NULL, table_name TEXT, link_id TEXT, status TEXT NOT NULL, payment_id TEXT, created_at INTEGER NOT NULL)`);
const catalog = { masala:3500, matcha:12000, rose:8500, lemon:5500 };
const auth = 'Basic ' + Buffer.from(key + ':' + secret).toString('base64');
const digest = (s, k) => crypto.createHmac('sha256', k).update(s).digest('hex');
const safeEqual = (a,b) => typeof a === 'string' && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a),Buffer.from(b));
async function razor(path, options={}) {
  const r = await fetch('https://api.razorpay.com/v1' + path,{...options,headers:{Authorization:auth,'Content-Type':'application/json'}});
  let data;
  try { data = await r.json(); }
  catch { throw new Error('Razorpay returned a non-JSON response (HTTP ' + r.status + ')'); }
  if (!r.ok) {
    const code = typeof data?.error?.code === 'string' ? data.error.code : 'UNKNOWN';
    const field = typeof data?.error?.field === 'string' ? data.error.field : 'unknown';
    console.error('Razorpay error:', { httpStatus: r.status, code, field, description: data?.error?.description, reason: data?.error?.reason, step: data?.error?.step });
    throw new Error('Razorpay request failed (HTTP ' + r.status + ', code=' + code + ', field=' + field + ')');
  }
  return data;
}
function markPaid(link) {
  const order = db.prepare('SELECT * FROM orders WHERE link_id=?').get(link.id);
  if (!order || link.status !== 'paid' || link.amount !== order.amount || link.amount_paid !== order.amount) return false;
  db.prepare("UPDATE orders SET status='paid' WHERE id=?").run(order.id);
  return true;
}
app.post('/webhooks/razorpay', express.raw({type:'application/json'}), (req,res)=>{
  if (!safeEqual(digest(req.body,webhookSecret),req.get('x-razorpay-signature'))) return res.sendStatus(400);
  const event=JSON.parse(req.body);
  if(event.event==='payment_link.paid') markPaid(event.payload.payment_link.entity);
  res.sendStatus(200);
});
app.use(express.json({limit:'16kb'}));
app.post('/payments', async(req,res)=>{
  try {
    const items=req.body.items;
    if(!Array.isArray(items)||!items.length||items.length>20) return res.sendStatus(400);
    let amount=0;
    for(const item of items){
      if(!Object.hasOwn(catalog,item.id)||!['full','half'].includes(item.size)||!Number.isInteger(item.qty)||item.qty<1||item.qty>20) return res.sendStatus(400);
      amount+=(item.size==='half'?Math.round(catalog[item.id]/200)*100:catalog[item.id])*item.qty;
    }
    const id=crypto.randomUUID();
    const table=typeof req.body.table==='string'?req.body.table.slice(0,40):'Not seated yet';
    db.prepare("INSERT INTO orders(id,amount,items,table_name,status,created_at) VALUES(?,?,?,?,?,?)").run(id,amount,JSON.stringify(items),table,'creating',Date.now());
    const link=await razor('/payment_links',{method:'POST',body:JSON.stringify({amount,currency:'INR',reference_id:id,description:'Steep & Sip tea order',notify:{sms:false,email:false},reminder_enable:false})});
    db.prepare("UPDATE orders SET link_id=?,status='pending' WHERE id=?").run(link.id,id);
    res.status(201).json({id,url:link.short_url});
  } catch(e){ console.error(e); res.status(503).json({error:'Unable to create payment. Please try again.'}); }
});
app.get('/payments/:id',async(req,res)=>{
  const order=db.prepare('SELECT * FROM orders WHERE id=?').get(req.params.id);
  if(!order) return res.sendStatus(404);
  if(order.status!=='paid'&&order.link_id){
    try{
      const link=await razor('/payment_links/'+encodeURIComponent(order.link_id));
      markPaid(link);
      if(['expired','cancelled'].includes(link.status)) db.prepare("UPDATE orders SET status=? WHERE id=? AND status!='paid'").run(link.status,order.id);
    }catch(e){console.error(e);return res.status(503).json({error:'Payment status temporarily unavailable'});}
  }
  const updated=db.prepare('SELECT * FROM orders WHERE id=?').get(order.id);
  res.json({id:updated.id,status:updated.status,total:updated.amount/100,rows:JSON.parse(updated.items),table:updated.table_name});
});
app.listen(Number(process.env.PORT)||3000);
