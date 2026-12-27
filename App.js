import React, { useMemo, useState } from 'react';
import {
  Alert,
  ImageBackground,
  Linking,
  ActivityIndicator,
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';

const C = {
  ink: '#202820', muted: '#777C70', green: '#214E38', deep: '#163B2B',
  lime: '#D8E7B6', cream: '#F7F5EE', paper: '#FFFFFF', line: '#E8E7DE',
  orange: '#C86B3C', pale: '#EFF2E8', softOrange: '#F8EDE4',
};

const teas = [
  { id: 'masala', name: 'Masala Chai', note: 'Strong Assam · ginger · cardamom', price: 35, category: 'Chai', rating: '4.9', image: 'https://images.unsplash.com/photo-1571934811356-5cc061b6821f?auto=format&fit=crop&w=900&q=85', tag: 'BESTSELLER' },
  { id: 'matcha', name: 'Iced Matcha', note: 'Stone-ground green tea · oat milk', price: 120, category: 'Coolers', rating: '4.8', image: 'https://images.unsplash.com/photo-1515823064-d6e0c04616a7?auto=format&fit=crop&w=900&q=85', tag: 'CHILLED' },
  { id: 'rose', name: 'Kashmiri Kahwa', note: 'Saffron · rose · toasted almonds', price: 85, category: 'Specials', rating: '4.9', image: 'https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=900&q=85', tag: 'HOUSE FAVOURITE' },
  { id: 'lemon', name: 'Lemon Ginger', note: 'Fresh ginger · honey · lemon', price: 55, category: 'Chai', rating: '4.7', image: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=900&q=85', tag: 'FRESH BREW' },
];
const PAYMENT_API = process.env.EXPO_PUBLIC_PAYMENT_API_URL;
const categories = ['All', 'Chai', 'Specials', 'Coolers'];
const sizes = [{ key: 'full', label: 'Full', factor: 1 }, { key: 'half', label: 'Half', factor: 0.5 }];

function Rupee({ amount, style }) {
  return <Text style={style}>₹{Number.isInteger(amount) ? amount : amount.toFixed(0)}</Text>;
}

function Pill({ children, active, onPress }) {
  return <Pressable onPress={onPress} style={[styles.pill, active && styles.pillActive]}><Text style={[styles.pillText, active && styles.pillTextActive]}>{children}</Text></Pressable>;
}

export default function App() {
  const [category, setCategory] = useState('All');
  const [cart, setCart] = useState({});
  const [sheet, setSheet] = useState('');
  const [tab, setTab] = useState('Home');
  const [table, setTable] = useState('Not seated yet');
  const [permission, requestPermission] = useCameraPermissions();
  const [order, setOrder] = useState(null);
  const [payment, setPayment] = useState(null);
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [rating, setRating] = useState(0);
  const [feedbackSent, setFeedbackSent] = useState(false);

  const cartRows = useMemo(() => Object.entries(cart).filter(([, qty]) => qty > 0).map(([key, qty]) => {
    const [id, size] = key.split(':');
    const tea = teas.find((item) => item.id === id);
    const option = sizes.find((item) => item.key === size);
    return { key, tea, size, qty, price: Math.round(tea.price * option.factor) };
  }), [cart]);
  const total = cartRows.reduce((sum, row) => sum + row.price * row.qty, 0);
  const itemCount = cartRows.reduce((sum, row) => sum + row.qty, 0);
  const shownTeas = category === 'All' ? teas : teas.filter((tea) => tea.category === category);

  function changeQty(key, delta) {
    setCart((prev) => ({ ...prev, [key]: Math.max(0, (prev[key] || 0) + delta) }));
  }
  function addTea(id, size = 'full') {
    changeQty(`${id}:${size}`, 1);
  }
  function scanned(data) {
    const match = data.match(/(?:table|tbl|t)[=/:\s-]*([a-z0-9-]+)/i);
    const found = match ? `Table ${match[1].toUpperCase()}` : `Table ${data.slice(-4).toUpperCase()}`;
    setTable(found);
    setSheet('');
    Alert.alert('You’re seated', `${found} is linked to your order.`);
  }
  async function beginScan() {
    if (!permission?.granted) {
      const result = await requestPermission();
      if (!result.granted) {
        Alert.alert('Camera access needed', 'Allow camera access in Settings to scan the table QR code.');
        return;
      }
    }
    setSheet('scan');
  }
  async function api(path, options) {
    if (!PAYMENT_API) throw new Error('Set EXPO_PUBLIC_PAYMENT_API_URL to your payment server.');
    const url = PAYMENT_API.trim().replace(/\/$/, '') + path;
    let response;
    try {
      response = await fetch(url, options);
    } catch (error) {
      console.warn('Payment API network error:', path, error);
      throw new Error('Could not reach the payment server. Check your internet connection and try again.');
    }
    if (!response.ok) {
      console.warn('Payment API HTTP error:', path, response.status);
      throw new Error(`Payment server returned HTTP ${response.status}. Please try again later.`);
    }
    try {
      return await response.json();
    } catch (error) {
      console.warn('Payment API invalid response:', path, error);
      throw new Error('Payment server returned an invalid response.');
    }
  }
  async function beginPayment() {
    if (paymentBusy) return;
    setPaymentBusy(true);
    try {
      const next = await api('/payments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: cartRows.map(row => ({ id: row.tea.id, size: row.size, qty: row.qty })), table }) });
      if (!next || typeof next.id !== 'string' || typeof next.url !== 'string') {
        throw new Error('Payment server returned an invalid payment link.');
      }
      setPayment(next);
      try {
        await Linking.openURL(next.url);
      } catch (error) {
        console.warn('Could not open payment link:', error);
        throw new Error('Payment was created, but the payment link could not open. Please try reopening it.');
      }
    } catch (e) { Alert.alert('Payment', e.message); }
    finally { setPaymentBusy(false); }
  }
  async function checkPayment() {
    if (!payment || paymentBusy) return;
    setPaymentBusy(true);
    try {
      const result = await api('/payments/' + encodeURIComponent(payment.id));
      if (result.status === 'paid') {
        const rows = result.rows.map(item => {
          const tea = teas.find(t => t.id === item.id);
          return { key: item.id + ':' + item.size, tea, size: item.size, qty: item.qty, price: Math.round(tea.price * (item.size === 'half' ? 0.5 : 1)) };
        });
        setOrder({ number: result.id.slice(0,8), queue: '—', total: result.total, rows, table: result.table });
        setCart({}); setPayment(null); setRating(0); setFeedbackSent(false); setSheet(''); setTab('Orders');
      } else if (['expired','cancelled'].includes(result.status)) {
        setPayment(null); Alert.alert('Payment not completed', 'Please try again.');
      } else Alert.alert('Payment pending', 'Complete the UPI payment, then check again.');
    } catch (e) { Alert.alert('Payment', e.message); }
    finally { setPaymentBusy(false); }
  }

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar barStyle="dark-content" backgroundColor={C.cream} />
      {tab === 'Home' ? (
        <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
          <View style={styles.topline}>
            <View><Text style={styles.eyebrow}>GOOD TEA. GOOD DAYS.</Text><Text style={styles.brand}>steep <Text style={styles.amp}>&</Text> sip</Text></View>
            <Pressable style={styles.avatar} onPress={() => Alert.alert('Steep & Sip', 'Freshly brewed for you, every day.')}><Text style={styles.avatarText}>S</Text></Pressable>
          </View>

          <View style={styles.locationRow}><Text style={styles.locationPin}>⌖</Text><View style={{ flex: 1 }}><Text style={styles.smallCaps}>ORDERING FROM</Text><Text style={styles.locationName}>Steep & Sip · Main Street</Text></View><Text style={styles.chevron}>⌄</Text></View>

          <ImageBackground source={{ uri: 'https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=1400&q=90' }} imageStyle={styles.heroImage} style={styles.hero}>
            <View style={styles.heroShade} />
            <View style={styles.heroText}><Text style={styles.heroKicker}>A LITTLE PAUSE, BREWED FRESH</Text><Text style={styles.heroTitle}>Your tea break{ '\n' }is calling.</Text><Text style={styles.heroSub}>Made with care. Served with a smile.</Text></View>
            <Text style={styles.heroStamp}>EST. 2024  ·  BLR</Text>
          </ImageBackground>

          <Pressable style={styles.tableCard} onPress={beginScan}>
            <View style={styles.qrBox}><Text style={styles.qrGlyph}>▦</Text></View>
            <View style={{ flex: 1 }}><Text style={styles.tableTitle}>{table === 'Not seated yet' ? 'Scan your table QR' : `${table} linked`}</Text><Text style={styles.tableCopy}>{table === 'Not seated yet' ? 'Dine in? Scan to connect your table' : 'Your order will be brought to your table'}</Text></View>
            <Text style={styles.tableArrow}>↗</Text>
          </Pressable>

          <View style={styles.sectionHead}><View><Text style={styles.sectionEyebrow}>BREWED FOR YOUR MOOD</Text><Text style={styles.sectionTitle}>Find your favourite</Text></View><Text style={styles.viewAll}>THE MENU</Text></View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryRow}>{categories.map((name) => <Pill key={name} active={category === name} onPress={() => setCategory(name)}>{name}</Pill>)}</ScrollView>

          <View style={styles.grid}>{shownTeas.map((tea) => <View key={tea.id} style={styles.productCard}>
            <ImageBackground source={{ uri: tea.image }} imageStyle={styles.productImage} style={styles.productPhoto}>
              <View style={styles.tag}><Text style={styles.tagText}>{tea.tag}</Text></View>
              <View style={styles.rating}><Text style={styles.star}>★</Text><Text style={styles.ratingText}>{tea.rating}</Text></View>
            </ImageBackground>
            <View style={styles.productInfo}><Text style={styles.productName}>{tea.name}</Text><Text style={styles.productNote} numberOfLines={2}>{tea.note}</Text><View style={styles.productFoot}><View><Text style={styles.priceLabel}>FULL CUP</Text><Rupee amount={tea.price} style={styles.price} /><Text style={styles.halfPrice}>Half ₹{Math.round(tea.price / 2)}</Text></View><View style={styles.productActions}><Pressable onPress={() => addTea(tea.id, 'half')} style={styles.halfBtn}><Text style={styles.halfText}>½</Text></Pressable><Pressable onPress={() => addTea(tea.id, 'full')} style={styles.addBtn}><Text style={styles.addText}>＋</Text></Pressable></View></View></View>
          </View>)}</View>
          <Text style={styles.footerNote}>Made fresh when you order <Text style={styles.footerDot}>✳</Text> brewed with love in Bengaluru</Text>
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={styles.ordersPage} showsVerticalScrollIndicator={false}>
          <Text style={styles.eyebrow}>YOUR TEA, YOUR TIME</Text><Text style={styles.ordersTitle}>Order status</Text>
          {!order ? <View style={styles.emptyCard}><Text style={styles.emptyIcon}>☕</Text><Text style={styles.emptyTitle}>Your next cup is waiting</Text><Text style={styles.emptyCopy}>Pick something lovely from the menu and we’ll keep you posted right here.</Text><Pressable style={styles.primaryBtn} onPress={() => setTab('Home')}><Text style={styles.primaryText}>Explore the menu</Text></Pressable></View> : <View style={styles.orderCard}>
            <View style={styles.orderTop}><View><Text style={styles.smallCaps}>ORDER NUMBER</Text><Text style={styles.orderNum}>#{order.number}</Text></View><View style={styles.queueBadge}><Text style={styles.queueLabel}>QUEUE</Text><Text style={styles.queueNum}>{order.queue}</Text></View></View>
            <View style={styles.divider} /><Text style={styles.statusTitle}>Your tea is being prepared <Text>🍵</Text></Text><Text style={styles.statusSub}>Freshly made, just for you.</Text>
            <View style={styles.timeline}>{[['✓', 'Order received', true], ['◌', 'Being prepared', true], ['○', 'Ready to serve', false], ['○', 'Order complete', false]].map(([icon, label, done], i) => <View key={label} style={styles.timeRow}><View style={[styles.timeIcon, done && styles.timeIconDone]}><Text style={[styles.timeIconText, done && styles.timeIconTextDone]}>{icon}</Text></View><Text style={[styles.timeLabel, done && styles.timeLabelDone]}>{label}</Text>{i === 1 && <View style={styles.preparingBadge}><Text style={styles.preparingText}>NOW</Text></View>}</View>)}</View>
            <View style={styles.orderItems}>{order.rows.map((row) => <View key={row.key} style={styles.orderItem}><Text style={styles.orderItemName}>{row.qty} × {row.tea.name} · {row.size}</Text><Rupee amount={row.price * row.qty} style={styles.orderItemPrice} /></View>)}</View>
            <View style={styles.orderMeta}><Text style={styles.metaText}>⌖  {order.table}</Text><Text style={styles.metaText}>TOTAL  ₹{order.total}</Text></View>
            <Pressable style={[styles.primaryBtn, styles.completeBtn]} onPress={() => Alert.alert('Order complete', 'Enjoy your tea! You can leave feedback below.', [{ text: 'Sounds good', onPress: () => setOrder({ ...order, completed: true }) }])}><Text style={styles.primaryText}>{order.completed ? 'Order complete ✓' : 'I’ve received my tea'}</Text></Pressable>
            {order.completed && !feedbackSent && <View style={styles.feedback}><Text style={styles.feedbackTitle}>How was your brew?</Text><View style={styles.starsRow}>{[1, 2, 3, 4, 5].map((n) => <Pressable key={n} onPress={() => setRating(n)}><Text style={[styles.feedbackStar, rating >= n && styles.feedbackStarActive]}>★</Text></Pressable>)}</View><Pressable style={[styles.primaryBtn, styles.feedbackBtn]} onPress={() => { if (!rating) return Alert.alert('Choose a rating', 'Tap a star to rate your tea.'); setFeedbackSent(true); Alert.alert('Thank you!', 'Your feedback means a lot to us.'); }}><Text style={styles.primaryText}>Send feedback</Text></Pressable></View>}
            {feedbackSent && <Text style={styles.thanks}>Thanks for sharing the love ✳</Text>}
          </View>}
        </ScrollView>
      )}

      <View style={styles.bottomBar}>
        {itemCount > 0 && tab === 'Home' ? <><Pressable style={styles.cartSummary} onPress={() => setSheet(payment ? 'payment' : 'cart')}><View style={styles.cartCount}><Text style={styles.cartCountText}>{itemCount}</Text></View><View><Text style={styles.cartLabel}>YOUR TEA BAG</Text><Rupee amount={total} style={styles.cartTotal} /></View></Pressable><Pressable style={styles.checkoutBtn} onPress={() => setSheet(payment ? 'payment' : 'cart')}><Text style={styles.checkoutText}>View bag  ↗</Text></Pressable></> : <>
          <Pressable style={styles.navItem} onPress={() => setTab('Home')}><Text style={[styles.navIcon, tab === 'Home' && styles.navOn]}>⌂</Text><Text style={[styles.navLabel, tab === 'Home' && styles.navOn]}>Home</Text></Pressable>
          <Pressable style={styles.navItem} onPress={() => setTab('Orders')}><Text style={[styles.navIcon, tab === 'Orders' && styles.navOn]}>◷</Text><Text style={[styles.navLabel, tab === 'Orders' && styles.navOn]}>Orders</Text>{order && !order.completed && <View style={styles.navDot} />}</Pressable>
          {tab === 'Home' && <Pressable style={styles.navCart} onPress={() => setSheet(payment ? 'payment' : 'cart')}><Text style={styles.navCartIcon}>♧</Text><Text style={styles.navLabel}>Bag</Text></Pressable>}
        </>}
      </View>

      <Modal visible={sheet === 'cart'} transparent animationType="slide" onRequestClose={() => setSheet('')}>
        <View style={styles.modalWrap}><Pressable style={styles.modalScrim} onPress={() => setSheet('')} /><View style={styles.sheet}>
          <View style={styles.sheetHandle} /><View style={styles.sheetHead}><View><Text style={styles.sectionEyebrow}>GOOD CHOICE</Text><Text style={styles.sheetTitle}>Your tea bag</Text></View><Pressable onPress={() => setSheet('')} style={styles.closeBtn}><Text style={styles.closeText}>×</Text></Pressable></View>
          {table !== 'Not seated yet' && <Text style={styles.seatHint}>⌖  {table} · dine-in</Text>}
          <ScrollView style={styles.cartList} showsVerticalScrollIndicator={false}>{cartRows.length === 0 ? <Text style={styles.emptyCart}>Your bag is empty. Add a cup from the menu.</Text> : cartRows.map((row) => <View key={row.key} style={styles.cartRow}><View style={styles.cartItemText}><Text style={styles.cartItemName}>{row.tea.name}</Text><Text style={styles.cartItemSub}>₹{row.price} · {row.size === 'full' ? 'Full cup' : 'Half cup'}</Text></View><View style={styles.qtyStepper}><Pressable disabled={!!payment} onPress={() => changeQty(row.key, -1)} style={styles.stepBtn}><Text style={styles.stepText}>−</Text></Pressable><Text style={styles.qtyNum}>{row.qty}</Text><Pressable disabled={!!payment} onPress={() => changeQty(row.key, 1)} style={styles.stepBtn}><Text style={styles.stepText}>＋</Text></Pressable></View></View>)}</ScrollView>
          <View style={styles.sizeHint}><Text style={styles.sizeHintText}>Tap ½ or + on a menu item to add half or full cups.</Text></View>
          <View style={styles.totalLine}><Text style={styles.totalLabel}>TOTAL</Text><Rupee amount={total} style={styles.totalAmount} /></View>
          <Pressable style={[styles.primaryBtn, !cartRows.length && styles.disabledBtn]} disabled={!!payment} onPress={() => cartRows.length && setSheet('payment')}><Text style={styles.primaryText}>Continue to payment  →</Text></Pressable>
        </View></View>
      </Modal>

      <Modal visible={sheet === 'payment'} transparent animationType="slide" onRequestClose={() => setSheet('cart')}>
        <View style={styles.modalWrap}><Pressable style={styles.modalScrim} onPress={() => setSheet('')} /><View style={styles.sheet}>
          <View style={styles.sheetHandle} /><View style={styles.sheetHead}><View><Text style={styles.sectionEyebrow}>ALMOST TEA TIME</Text><Text style={styles.sheetTitle}>Pay with UPI</Text></View><Pressable onPress={() => setSheet(payment ? 'payment' : 'cart')} style={styles.closeBtn}><Text style={styles.closeText}>×</Text></Pressable></View>
          <View style={styles.payAmount}><Text style={styles.payLabel}>AMOUNT TO PAY</Text><Rupee amount={total} style={styles.payValue} /></View>
          <View style={styles.upiCard}><Text style={styles.upiIcon}>↗</Text><View style={{ flex: 1 }}><Text style={styles.upiTitle}>Pay securely with Razorpay UPI</Text><Text style={styles.upiCopy}>Complete payment in your UPI app, then return here to confirm.</Text></View></View>
          <Text style={styles.demoNotice}>Your order is confirmed only after server-side payment verification.</Text>
          <Pressable style={styles.primaryBtn} disabled={paymentBusy} onPress={payment ? checkPayment : beginPayment}>{paymentBusy ? <ActivityIndicator color="white" /> : <Text style={styles.primaryText}>{payment ? 'Check payment status' : 'Pay with UPI  →'}</Text>}</Pressable>{payment && <Pressable style={styles.backLink} onPress={() => Linking.openURL(payment.url).catch(e => Alert.alert('Payment', e.message))}><Text style={styles.backLinkText}>Reopen payment link</Text></Pressable>}
          <Pressable style={styles.backLink} onPress={() => setSheet(payment ? 'payment' : 'cart')}><Text style={styles.backLinkText}>Back to your tea bag</Text></Pressable>
        </View></View>
      </Modal>

      <Modal visible={sheet === 'scan'} animationType="slide" onRequestClose={() => setSheet('')}>
        <View style={styles.scanScreen}><View style={styles.scanTop}><Pressable onPress={() => setSheet('')}><Text style={styles.scanClose}>×</Text></Pressable><Text style={styles.scanTitle}>Scan table QR</Text><View style={{ width: 40 }} /></View>
          {permission?.granted ? <CameraView style={styles.camera} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={({ data }) => scanned(data)} /> : <View style={[styles.camera, styles.cameraFallback]}><Text style={styles.scanPermText}>Camera permission is required to scan a table code.</Text></View>}
          <View style={styles.scanOverlay} pointerEvents="none"><View style={styles.scanFrame}><View style={[styles.corner, styles.cornerTL]} /><View style={[styles.corner, styles.cornerTR]} /><View style={[styles.corner, styles.cornerBL]} /><View style={[styles.corner, styles.cornerBR]} /></View><Text style={styles.scanHint}>Place the table QR code inside the frame</Text></View>
          <Pressable style={styles.sampleTable} onPress={() => { setTable('Table 04'); setSheet(''); }}><Text style={styles.sampleTableText}>No QR handy?  Use sample Table 04</Text></Pressable>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.cream }, page: { paddingHorizontal: 22, paddingTop: 14, paddingBottom: 124 },
  topline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 17 }, eyebrow: { fontSize: 9, letterSpacing: 2.1, color: C.muted, fontWeight: '700' }, brand: { fontSize: 29, lineHeight: 34, color: C.deep, fontFamily: 'Georgia', fontWeight: '700', letterSpacing: -1.2 }, amp: { color: C.orange, fontStyle: 'italic' }, avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.lime, alignItems: 'center', justifyContent: 'center' }, avatarText: { color: C.deep, fontWeight: '800', fontSize: 17 },
  locationRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line, gap: 10 }, locationPin: { fontSize: 23, color: C.orange }, smallCaps: { fontSize: 8, letterSpacing: 1.5, color: C.muted, fontWeight: '800' }, locationName: { marginTop: 3, fontSize: 12, color: C.ink, fontWeight: '700' }, chevron: { color: C.muted, fontSize: 19, paddingHorizontal: 5 },
  hero: { height: 190, marginTop: 16, borderRadius: 19, overflow: 'hidden', justifyContent: 'center', padding: 20, backgroundColor: C.deep }, heroImage: { borderRadius: 19 }, heroShade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(16,34,24,0.47)' }, heroText: { maxWidth: 260 }, heroKicker: { color: '#DFE8CC', fontSize: 8, letterSpacing: 1.5, fontWeight: '800' }, heroTitle: { fontSize: 31, lineHeight: 33, fontFamily: 'Georgia', color: 'white', fontWeight: '700', marginTop: 9, letterSpacing: -0.7 }, heroSub: { color: '#F2F0E9', fontSize: 10, marginTop: 8 }, heroStamp: { position: 'absolute', bottom: 15, right: 16, color: 'rgba(255,255,255,0.75)', fontSize: 8, letterSpacing: 1.2, fontWeight: '700' },
  tableCard: { marginTop: 13, padding: 13, borderRadius: 14, backgroundColor: C.paper, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: C.line }, qrBox: { width: 40, height: 40, borderRadius: 11, backgroundColor: C.pale, alignItems: 'center', justifyContent: 'center' }, qrGlyph: { fontSize: 26, color: C.green }, tableTitle: { fontSize: 12, color: C.ink, fontWeight: '800' }, tableCopy: { fontSize: 9, color: C.muted, marginTop: 4 }, tableArrow: { color: C.green, fontSize: 18, fontWeight: '700', paddingHorizontal: 4 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 27, marginBottom: 13 }, sectionEyebrow: { color: C.orange, fontSize: 8, fontWeight: '800', letterSpacing: 1.5 }, sectionTitle: { color: C.ink, fontSize: 21, fontWeight: '700', fontFamily: 'Georgia', marginTop: 4 }, viewAll: { fontSize: 8, letterSpacing: 1, fontWeight: '800', color: C.green, paddingBottom: 3 }, categoryRow: { gap: 8, paddingBottom: 16 }, pill: { borderWidth: 1, borderColor: C.line, borderRadius: 30, paddingHorizontal: 15, paddingVertical: 8, backgroundColor: 'transparent' }, pillActive: { backgroundColor: C.green, borderColor: C.green }, pillText: { fontSize: 10, color: C.muted, fontWeight: '700' }, pillTextActive: { color: 'white' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 13 }, productCard: { width: '48.2%', borderRadius: 15, backgroundColor: C.paper, overflow: 'hidden', borderWidth: 1, borderColor: C.line }, productPhoto: { height: 126, backgroundColor: '#DAD8CE', justifyContent: 'space-between', padding: 9 }, productImage: { borderTopLeftRadius: 14, borderTopRightRadius: 14 }, tag: { backgroundColor: 'rgba(255,255,255,0.92)', paddingHorizontal: 7, paddingVertical: 4, borderRadius: 20, alignSelf: 'flex-start' }, tagText: { fontSize: 6, letterSpacing: 0.9, color: C.deep, fontWeight: '800' }, rating: { backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 12, paddingHorizontal: 7, paddingVertical: 4, flexDirection: 'row', alignItems: 'center', gap: 3, alignSelf: 'flex-end' }, star: { color: '#C17B29', fontSize: 9 }, ratingText: { fontSize: 8, color: C.ink, fontWeight: '800' }, productInfo: { padding: 10 }, productName: { fontSize: 12, fontWeight: '800', color: C.ink }, productNote: { fontSize: 8, color: C.muted, lineHeight: 12, height: 25, marginTop: 4 }, productFoot: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 8 }, productActions: { flexDirection: 'row', alignItems: 'center', gap: 5 }, halfBtn: { height: 30, minWidth: 30, paddingHorizontal: 5, backgroundColor: C.pale, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }, halfText: { color: C.green, fontSize: 13, fontWeight: '900' }, priceLabel: { fontSize: 7, color: C.muted, letterSpacing: 1, fontWeight: '700' }, price: { color: C.deep, fontSize: 16, fontWeight: '800', marginTop: 2 }, halfPrice: { color: C.muted, fontSize: 7, fontWeight: '600', marginTop: 1 }, addBtn: { width: 30, height: 30, backgroundColor: C.green, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }, addText: { color: 'white', fontSize: 20, lineHeight: 24, fontWeight: '500' }, footerNote: { marginTop: 23, color: C.muted, textAlign: 'center', fontSize: 8, letterSpacing: 0.4 }, footerDot: { color: C.orange },
  bottomBar: { position: 'absolute', bottom: 0, left: 0, right: 0, minHeight: 73, backgroundColor: C.paper, borderTopWidth: 1, borderColor: C.line, paddingHorizontal: 30, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' }, navItem: { alignItems: 'center', justifyContent: 'center', minWidth: 58, position: 'relative' }, navIcon: { fontSize: 23, color: '#A4A79D', lineHeight: 27 }, navLabel: { fontSize: 8, color: '#999D93', fontWeight: '700', marginTop: 2 }, navOn: { color: C.green }, navDot: { position: 'absolute', right: 13, top: -1, width: 7, height: 7, borderRadius: 5, backgroundColor: C.orange }, navCart: { alignItems: 'center', justifyContent: 'center' }, navCartIcon: { fontSize: 21, color: '#A4A79D', lineHeight: 27 }, cartSummary: { flexDirection: 'row', alignItems: 'center', gap: 10 }, cartCount: { height: 31, minWidth: 31, borderRadius: 16, backgroundColor: C.lime, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 }, cartCountText: { color: C.deep, fontSize: 12, fontWeight: '900' }, cartLabel: { color: C.muted, fontSize: 7, letterSpacing: 1.3, fontWeight: '800' }, cartTotal: { color: C.ink, fontWeight: '800', fontSize: 16, marginTop: 1 }, checkoutBtn: { backgroundColor: C.green, paddingHorizontal: 21, paddingVertical: 13, borderRadius: 13 }, checkoutText: { color: 'white', fontWeight: '800', fontSize: 11 },
  ordersPage: { paddingHorizontal: 23, paddingTop: 28, paddingBottom: 120 }, ordersTitle: { fontSize: 32, fontFamily: 'Georgia', color: C.ink, fontWeight: '700', marginTop: 4, marginBottom: 20 }, emptyCard: { marginTop: 62, padding: 28, borderRadius: 20, backgroundColor: C.paper, alignItems: 'center', borderWidth: 1, borderColor: C.line }, emptyIcon: { fontSize: 43, marginBottom: 13 }, emptyTitle: { color: C.ink, fontSize: 18, fontFamily: 'Georgia', fontWeight: '700', textAlign: 'center' }, emptyCopy: { textAlign: 'center', color: C.muted, fontSize: 11, lineHeight: 17, marginTop: 9, marginBottom: 20 }, primaryBtn: { height: 49, backgroundColor: C.green, borderRadius: 13, alignItems: 'center', justifyContent: 'center' }, primaryText: { color: 'white', fontWeight: '800', fontSize: 11, letterSpacing: 0.2 }, orderCard: { backgroundColor: C.paper, padding: 18, borderRadius: 18, borderWidth: 1, borderColor: C.line }, orderTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, orderNum: { color: C.ink, fontSize: 21, fontWeight: '800', marginTop: 4, letterSpacing: 0.4 }, queueBadge: { backgroundColor: C.pale, width: 53, height: 53, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }, queueLabel: { color: C.muted, fontSize: 7, letterSpacing: 1, fontWeight: '800' }, queueNum: { color: C.green, fontSize: 19, fontWeight: '900', marginTop: 1 }, divider: { height: 1, backgroundColor: C.line, marginVertical: 15 }, statusTitle: { color: C.ink, fontSize: 15, fontWeight: '800' }, statusSub: { color: C.muted, fontSize: 10, marginTop: 4 }, timeline: { marginTop: 17, marginBottom: 7 }, timeRow: { flexDirection: 'row', alignItems: 'center', minHeight: 37, gap: 11 }, timeIcon: { width: 23, height: 23, borderRadius: 12, backgroundColor: '#F0F0EA', alignItems: 'center', justifyContent: 'center' }, timeIconDone: { backgroundColor: C.green }, timeIconText: { color: '#A1A59B', fontSize: 12, fontWeight: '800' }, timeIconTextDone: { color: 'white' }, timeLabel: { color: '#A1A59B', fontSize: 10, fontWeight: '600' }, timeLabelDone: { color: C.ink }, preparingBadge: { backgroundColor: C.softOrange, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 10, marginLeft: 'auto' }, preparingText: { color: C.orange, fontSize: 7, fontWeight: '900', letterSpacing: 0.7 }, orderItems: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line, paddingVertical: 10, marginTop: 7, gap: 8 }, orderItem: { flexDirection: 'row', justifyContent: 'space-between' }, orderItemName: { color: C.muted, fontSize: 9, textTransform: 'capitalize' }, orderItemPrice: { color: C.ink, fontSize: 9, fontWeight: '800' }, orderMeta: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, marginBottom: 15 }, metaText: { color: C.muted, fontSize: 8, fontWeight: '800', letterSpacing: 0.5 }, completeBtn: { marginTop: 0 }, feedback: { borderTopWidth: 1, borderColor: C.line, marginTop: 18, paddingTop: 16 }, feedbackTitle: { textAlign: 'center', color: C.ink, fontFamily: 'Georgia', fontSize: 16, fontWeight: '700' }, starsRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginVertical: 12 }, feedbackStar: { color: '#D9D9D1', fontSize: 29 }, feedbackStarActive: { color: '#D19235' }, feedbackBtn: { marginTop: 2 }, thanks: { textAlign: 'center', color: C.green, paddingTop: 18, fontWeight: '800', fontSize: 11 },
  modalWrap: { flex: 1, justifyContent: 'flex-end' }, modalScrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(19,30,23,0.38)' }, sheet: { backgroundColor: C.cream, paddingHorizontal: 23, paddingTop: 10, paddingBottom: 31, borderTopLeftRadius: 25, borderTopRightRadius: 25, minHeight: 390 }, sheetHandle: { width: 38, height: 4, borderRadius: 4, backgroundColor: '#D8D8CE', alignSelf: 'center', marginBottom: 19 }, sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }, sheetTitle: { color: C.ink, fontSize: 24, fontFamily: 'Georgia', fontWeight: '700', marginTop: 4 }, closeBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#EBE9E0', alignItems: 'center', justifyContent: 'center' }, closeText: { fontSize: 23, lineHeight: 25, color: C.ink }, seatHint: { color: C.green, fontWeight: '700', fontSize: 10, marginBottom: 9 }, cartList: { maxHeight: 225 }, emptyCart: { textAlign: 'center', color: C.muted, paddingVertical: 35, fontSize: 11 }, cartRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderColor: C.line }, cartItemName: { color: C.ink, fontSize: 12, fontWeight: '800' }, cartItemSub: { color: C.muted, fontSize: 9, marginTop: 5, textTransform: 'capitalize' }, qtyStepper: { flexDirection: 'row', alignItems: 'center', gap: 11 }, stepBtn: { width: 27, height: 27, borderRadius: 9, backgroundColor: C.pale, alignItems: 'center', justifyContent: 'center' }, stepText: { color: C.green, fontSize: 17, lineHeight: 20, fontWeight: '700' }, qtyNum: { color: C.ink, fontWeight: '800', fontSize: 12, minWidth: 12, textAlign: 'center' }, sizeHint: { paddingTop: 10 }, sizeHintText: { color: C.muted, fontSize: 8 }, totalLine: { borderTopWidth: 1, borderColor: C.line, paddingTop: 14, marginTop: 10, marginBottom: 13, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, totalLabel: { color: C.muted, letterSpacing: 1.5, fontSize: 9, fontWeight: '800' }, totalAmount: { color: C.ink, fontSize: 20, fontWeight: '900' }, disabledBtn: { opacity: 0.45 }, payAmount: { backgroundColor: C.paper, borderRadius: 15, padding: 17, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderWidth: 1, borderColor: C.line, marginBottom: 13 }, payLabel: { color: C.muted, letterSpacing: 1.1, fontSize: 8, fontWeight: '800' }, payValue: { color: C.deep, fontSize: 24, fontWeight: '900' }, upiCard: { flexDirection: 'row', gap: 11, alignItems: 'center', padding: 14, backgroundColor: C.pale, borderRadius: 14 }, upiIcon: { color: C.green, fontSize: 22 }, upiTitle: { color: C.ink, fontSize: 11, fontWeight: '800' }, upiCopy: { color: C.muted, fontSize: 9, lineHeight: 14, marginTop: 4 }, demoNotice: { textAlign: 'center', color: C.orange, fontWeight: '800', fontSize: 7, letterSpacing: 0.7, marginVertical: 16 }, backLink: { alignItems: 'center', padding: 13 }, backLinkText: { color: C.muted, fontWeight: '700', fontSize: 10 },
  scanScreen: { flex: 1, backgroundColor: '#101A14' }, scanTop: { height: 100, paddingTop: 48, paddingHorizontal: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, scanClose: { color: 'white', fontSize: 30, width: 40 }, scanTitle: { color: 'white', fontSize: 15, fontWeight: '800' }, camera: { ...StyleSheet.absoluteFillObject, top: 100, bottom: 120 }, cameraFallback: { backgroundColor: '#19251D', alignItems: 'center', justifyContent: 'center' }, scanPermText: { color: 'white', textAlign: 'center', paddingHorizontal: 40 }, scanOverlay: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 60 }, scanFrame: { width: 245, height: 245, position: 'relative' }, corner: { position: 'absolute', width: 34, height: 34, borderColor: C.lime }, cornerTL: { left: 0, top: 0, borderLeftWidth: 3, borderTopWidth: 3, borderTopLeftRadius: 12 }, cornerTR: { right: 0, top: 0, borderRightWidth: 3, borderTopWidth: 3, borderTopRightRadius: 12 }, cornerBL: { left: 0, bottom: 0, borderLeftWidth: 3, borderBottomWidth: 3, borderBottomLeftRadius: 12 }, cornerBR: { right: 0, bottom: 0, borderRightWidth: 3, borderBottomWidth: 3, borderBottomRightRadius: 12 }, scanHint: { color: 'white', marginTop: 22, fontSize: 11, fontWeight: '600' }, sampleTable: { position: 'absolute', bottom: 35, alignSelf: 'center', paddingHorizontal: 17, paddingVertical: 12, backgroundColor: 'rgba(255,255,255,0.13)', borderRadius: 22 }, sampleTableText: { color: 'white', fontSize: 10, fontWeight: '700' },
});
