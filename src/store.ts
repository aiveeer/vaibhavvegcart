import { Language } from './i18n';
import {
  db,
  auth,
  handleFirestoreError,
  OperationType,
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where
} from './firebase';

export interface VegetableItem {
  id: string;
  name: Record<Language, string>;
  category: 'vegetables' | 'englishVegetables' | 'fruits';
  price: number;
  unit: string;
  emoji: string;
}

export interface CartItem {
  item: VegetableItem;
  quantity: number;
}

export interface OrderItem {
  itemId: string;
  name: Record<Language, string>;
  quantity: number;
  price: number;
  total: number;
  unit?: string;
  category?: 'vegetables' | 'englishVegetables' | 'fruits';
}

export interface Order {
  id: string;
  userId: string;
  userName: string;
  hotelName?: string;
  userPhone?: string;
  items: OrderItem[];
  totalAmount: number;
  status: 'pending' | 'approved' | 'rejected' | 'completed' | 'cancelled';
  paymentStatus: 'paid' | 'unpaid';
  date: string;
  createdAt: number;
}

export interface OrderStatusAlert {
  orderId: string;
  previousStatus: 'pending';
  newStatus: 'approved' | 'rejected';
  totalAmount: number;
  date: string;
  order: Order;
  timestamp: number;
}

export interface User {
  id: string;
  username: string;
  password?: string;
  name: string;
  phone: string;
  email?: string;
  role: 'admin' | 'staff' | 'user';
  hotelName?: string;
  address?: string;
  groupId?: string;
  status?: 'active' | 'inactive';
  createdAt?: number;
}

export interface UserGroup {
  id: string;
  name: string;
  userIds: string[];
  customPrices: Record<string, number>;
}

// ═══════════════════════════════════════════
// PRODUCT CATALOG (90 Fresh Items)
// ═══════════════════════════════════════════
export const products: VegetableItem[] = [
  // 🥬 रेग्युलर भाज्या — 50
  { id:'v1',  name:{mr:'कांदे',hi:'प्याज',en:'Onion'},               category:'vegetables', price:35, unit:'kg', emoji:'🧅' },
  { id:'v2',  name:{mr:'बटाटे',hi:'आलू',en:'Potato'},               category:'vegetables', price:30, unit:'kg', emoji:'🥔' },
  { id:'v3',  name:{mr:'टोमॅटो',hi:'टमाटर',en:'Tomato'},             category:'vegetables', price:40, unit:'kg', emoji:'🍅' },
  { id:'v4',  name:{mr:'कोबी',hi:'पत्ता गोभी',en:'Cabbage'},          category:'vegetables', price:25, unit:'kg', emoji:'🥬' },
  { id:'v5',  name:{mr:'फ्लॉवर',hi:'फूलगोभी',en:'Cauliflower'},      category:'vegetables', price:45, unit:'kg', emoji:'🥦' },
  { id:'v6',  name:{mr:'काकडी',hi:'खीरा',en:'Cucumber'},             category:'vegetables', price:30, unit:'kg', emoji:'🥒' },
  { id:'v7',  name:{mr:'गाजर',hi:'गाजर',en:'Carrot'},                category:'vegetables', price:50, unit:'kg', emoji:'🥕' },
  { id:'v8',  name:{mr:'मटार',hi:'मटर',en:'Green Peas'},             category:'vegetables', price:80, unit:'kg', emoji:'🫛' },
  { id:'v9',  name:{mr:'फरसबी',hi:'बीन्स',en:'Beans'},                category:'vegetables', price:60, unit:'kg', emoji:'🫘' },
  { id:'v10', name:{mr:'मिरची',hi:'मिर्च',en:'Green Chili'},         category:'vegetables', price:70, unit:'kg', emoji:'🌶️' },
  { id:'v11', name:{mr:'भेंडी',hi:'भिंडी',en:'Okra'},                category:'vegetables', price:50, unit:'kg', emoji:'🫛' },
  { id:'v12', name:{mr:'वांगे',hi:'बैगन',en:'Eggplant'},             category:'vegetables', price:40, unit:'kg', emoji:'🍆' },
  { id:'v13', name:{mr:'शेवगा',hi:'सहजन',en:'Drumstick'},           category:'vegetables', price:90, unit:'kg', emoji:'🥢' },
  { id:'v14', name:{mr:'आद्रक',hi:'अदरक',en:'Ginger'},              category:'vegetables', price:120, unit:'kg', emoji:'🫚' },
  { id:'v15', name:{mr:'लसून',hi:'लहसुन',en:'Garlic'},               category:'vegetables', price:180, unit:'kg', emoji:'🧄' },
  { id:'v16', name:{mr:'सोललेले लसून',hi:'छिला लहसुन',en:'Peeled Garlic'}, category:'vegetables', price:240, unit:'kg', emoji:'🧄' },
  { id:'v17', name:{mr:'शिमला',hi:'शिमला मिर्च',en:'Capsicum'},     category:'vegetables', price:55, unit:'kg', emoji:'🫑' },
  { id:'v18', name:{mr:'बीट',hi:'चुकंदर',en:'Beetroot'},             category:'vegetables', price:40, unit:'kg', emoji:'🟣' },
  { id:'v19', name:{mr:'कोथिंबीर',hi:'धनिया',en:'Coriander'},       category:'vegetables', price:30, unit:'bunch', emoji:'🌿' },
  { id:'v20', name:{mr:'मेथी',hi:'मेथी',en:'Fenugreek'},             category:'vegetables', price:25, unit:'bunch', emoji:'🌱' },
  { id:'v21', name:{mr:'पालक',hi:'पालक',en:'Spinach'},               category:'vegetables', price:25, unit:'bunch', emoji:'🥬' },
  { id:'v22', name:{mr:'पुदीना',hi:'पुदीना',en:'Mint'},              category:'vegetables', price:20, unit:'bunch', emoji:'🌿' },
  { id:'v23', name:{mr:'कांदा पात',hi:'हरा प्याज',en:'Spring Onion'},category:'vegetables', price:35, unit:'kg', emoji:'🧅' },
  { id:'v24', name:{mr:'कडीपत्ता',hi:'कढ़ी पत्ता',en:'Curry Leaves'},category:'vegetables', price:15, unit:'bunch', emoji:'🍃' },
  { id:'v25', name:{mr:'दोडके',hi:'तुरई',en:'Ridge Gourd'},          category:'vegetables', price:50, unit:'kg', emoji:'🥒' },
  { id:'v26', name:{mr:'गिलके',hi:'गिलकी',en:'Sponge Gourd'},       category:'vegetables', price:50, unit:'kg', emoji:'🥒' },
  { id:'v27', name:{mr:'कारले',hi:'करेला',en:'Bitter Gourd'},        category:'vegetables', price:60, unit:'kg', emoji:'🥒' },
  { id:'v28', name:{mr:'भरता वांगे',hi:'भर्ता बैगन',en:'Bharata Eggplant'}, category:'vegetables', price:45, unit:'kg', emoji:'🍆' },
  { id:'v29', name:{mr:'चवळी',hi:'लोबिया',en:'Black Eyed Peas'},    category:'vegetables', price:55, unit:'kg', emoji:'🫘' },
  { id:'v30', name:{mr:'डांगर',hi:'डांगर',en:'Dangar'},              category:'vegetables', price:40, unit:'kg', emoji:'🌾' },
  { id:'v31', name:{mr:'तोंडले',hi:'तिंडा',en:'Ivy Gourd'},         category:'vegetables', price:60, unit:'kg', emoji:'🥒' },
  { id:'v32', name:{mr:'वाल',hi:'सेम',en:'Broad Beans'},             category:'vegetables', price:70, unit:'kg', emoji:'🫘' },
  { id:'v33', name:{mr:'गवार',hi:'ग्वार',en:'Cluster Beans'},       category:'vegetables', price:65, unit:'kg', emoji:'🫛' },
  { id:'v34', name:{mr:'दुधी भोपळा',hi:'लौकी',en:'Bottle Gourd'},   category:'vegetables', price:35, unit:'kg', emoji:'🫛' },
  { id:'v35', name:{mr:'हरा भारत',hi:'हरा भरा',en:'Hara Bharat'},   category:'vegetables', price:50, unit:'kg', emoji:'🥬' },
  { id:'v36', name:{mr:'आरवी',hi:'अरबी',en:'Colocasia'},            category:'vegetables', price:60, unit:'kg', emoji:'🟤' },
  { id:'v37', name:{mr:'का मिरची',hi:'काली मिर्च',en:'Black Pepper Chili'}, category:'vegetables', price:85, unit:'kg', emoji:'🌶️' },
  { id:'v38', name:{mr:'त मिरची',hi:'तिखी मिर्च',en:'Hot Chili'},    category:'vegetables', price:75, unit:'kg', emoji:'🌶️' },
  { id:'v39', name:{mr:'दिलपसंद',hi:'दिलपसंद',en:'Dilpasand'},      category:'vegetables', price:50, unit:'kg', emoji:'🥬' },
  { id:'v40', name:{mr:'स्टॉपभाजी',hi:'स्टॉपभाजी',en:'Stop Bhaji'},category:'vegetables', price:40, unit:'kg', emoji:'🥬' },
  { id:'v41', name:{mr:'रताळे',hi:'शकरकंद',en:'Sweet Potato'},      category:'vegetables', price:50, unit:'kg', emoji:'🍠' },
  { id:'v42', name:{mr:'कैरी',hi:'कच्चा आम',en:'Raw Mango'},        category:'vegetables', price:65, unit:'kg', emoji:'🥭' },
  { id:'v43', name:{mr:'पान',hi:'पान',en:'Betel Leaf'},              category:'vegetables', price:30, unit:'pack', emoji:'🍃' },
  { id:'v44', name:{mr:'शेपू भाजी',hi:'सोआ भाजी',en:'Dill Leaves'},category:'vegetables', price:25, unit:'bunch', emoji:'🌿' },
  { id:'v45', name:{mr:'चुका भाजी',hi:'चुका भाजी',en:'Sorrel Leaves'},category:'vegetables', price:25, unit:'bunch', emoji:'🥬' },
  { id:'v46', name:{mr:'मुळे',hi:'मूली',en:'Radish'},                category:'vegetables', price:35, unit:'kg', emoji:'🥕' },
  { id:'v47', name:{mr:'करडी',hi:'करडी',en:'Safflower Leaves'},     category:'vegetables', price:30, unit:'bunch', emoji:'🌿' },
  { id:'v48', name:{mr:'मटकी',hi:'मोठ',en:'Moth Beans'},            category:'vegetables', price:70, unit:'kg', emoji:'🫘' },
  { id:'v49', name:{mr:'दमआलू',hi:'दम आलू',en:'Dam Aloo'},          category:'vegetables', price:40, unit:'kg', emoji:'🥔' },
  { id:'v50', name:{mr:'केळीपान',hi:'केले का पत्ता',en:'Banana Leaf'},category:'vegetables', price:20, unit:'pc', emoji:'🍃' },

  // 🥦 इंग्लिश भाज्या — 25
  { id:'ev1',  name:{mr:'रेड कॅप्सिकम',hi:'लाल शिमला मिर्च',en:'Red Capsicum'},       category:'englishVegetables', price:140, unit:'kg', emoji:'🌶️' },
  { id:'ev2',  name:{mr:'यलो कॅप्सिकम',hi:'पीली शिमला मिर्च',en:'Yellow Capsicum'},   category:'englishVegetables', price:140, unit:'kg', emoji:'🫑' },
  { id:'ev3',  name:{mr:'ब्रोकोली',hi:'ब्रोकली',en:'Broccoli'},                        category:'englishVegetables', price:120, unit:'kg', emoji:'🥦' },
  { id:'ev4',  name:{mr:'रेड कॅबेज',hi:'लाल पत्ता गोभी',en:'Red Cabbage'},             category:'englishVegetables', price:80, unit:'kg', emoji:'🥬' },
  { id:'ev5',  name:{mr:'सेलेरी',hi:'अजवाइन',en:'Celery'},                             category:'englishVegetables', price:90, unit:'kg', emoji:'🥒' },
  { id:'ev6',  name:{mr:'बेसिल',hi:'तुलसी',en:'Basil'},                                  category:'englishVegetables', price:150, unit:'kg', emoji:'🌿' },
  { id:'ev7',  name:{mr:'लेमन ग्रास',hi:'लेमन ग्रास',en:'Lemon Grass'},                 category:'englishVegetables', price:80, unit:'kg', emoji:'🌾' },
  { id:'ev8',  name:{mr:'बेबी कॉर्न',hi:'बेबी कॉर्न',en:'Baby Corn'},                   category:'englishVegetables', price:110, unit:'kg', emoji:'🌽' },
  { id:'ev9',  name:{mr:'मशरूम',hi:'मशरूम',en:'Mushroom'},                              category:'englishVegetables', price:180, unit:'pack', emoji:'🍄' },
  { id:'ev10', name:{mr:'झुकिनी ग्रीन',hi:'हरी ज़ुकीनी',en:'Zucchini Green'},           category:'englishVegetables', price:90, unit:'kg', emoji:'🥒' },
  { id:'ev11', name:{mr:'झुकिनी यलो',hi:'पीली ज़ुकीनी',en:'Zucchini Yellow'},           category:'englishVegetables', price:95, unit:'kg', emoji:'🥒' },
  { id:'ev12', name:{mr:'पार्सले',hi:'पार्सली',en:'Parsley'},                           category:'englishVegetables', price:130, unit:'kg', emoji:'🌿' },
  { id:'ev13', name:{mr:'चेरी टोमॅटो',hi:'चेरी टमाटर',en:'Cherry Tomatoes'},            category:'englishVegetables', price:160, unit:'kg', emoji:'🍅' },
  { id:'ev14', name:{mr:'लोलो रोसो',hi:'लोलो रोसो',en:'Lollo Rosso'},                   category:'englishVegetables', price:120, unit:'kg', emoji:'🥬' },
  { id:'ev15', name:{mr:'रोझमेरी',hi:'रोज़मेरी',en:'Rosemary'},                         category:'englishVegetables', price:200, unit:'kg', emoji:'🌿' },
  { id:'ev16', name:{mr:'इंग्लिश काकडी',hi:'अंग्रेजी खीरा',en:'English Cucumber'},      category:'englishVegetables', price:50, unit:'kg', emoji:'🥒' },
  { id:'ev17', name:{mr:'थाई जिंजर',hi:'थाई अदरक',en:'Thai Ginger'},                   category:'englishVegetables', price:160, unit:'kg', emoji:'🫚' },
  { id:'ev18', name:{mr:'थाई चिली',hi:'थाई मिर्च',en:'Thai Chilli'},                    category:'englishVegetables', price:140, unit:'kg', emoji:'🌶️' },
  { id:'ev19', name:{mr:'पाक चॉय',hi:'पाक चॉय',en:'Pak Choy'},                         category:'englishVegetables', price:110, unit:'kg', emoji:'🥬' },
  { id:'ev20', name:{mr:'काळे पत्ता',hi:'केल पत्ता',en:'Kale Patta'},                  category:'englishVegetables', price:130, unit:'kg', emoji:'🥬' },
  { id:'ev21', name:{mr:'आइसबर्ग लेट्यूस',hi:'आइसबर्ग लेट्यूस',en:'Iceberg Lettuce'}, category:'englishVegetables', price:90, unit:'kg', emoji:'🥬' },
  { id:'ev22', name:{mr:'ॲव्होकॅडो',hi:'एवोकाडो',en:'Avocado'},                         category:'englishVegetables', price:280, unit:'kg', emoji:'🥑' },
  { id:'ev23', name:{mr:'बेबी कॅरट',hi:'बेबी गाजर',en:'Baby Carrot'},                   category:'englishVegetables', price:100, unit:'kg', emoji:'🥕' },
  { id:'ev24', name:{mr:'कमळ कांदी',hi:'कमल ककड़ी',en:'Kamal Kakdi'},                   category:'englishVegetables', price:110, unit:'kg', emoji:'🪷' },
  { id:'ev25', name:{mr:'ऍस्पॅरॅगस',hi:'शतावरी',en:'Asparagus'},                       category:'englishVegetables', price:320, unit:'kg', emoji:'🌿' },

  // 🍎 फळे — 15
  { id:'f1',  name:{mr:'सफरचंद',hi:'सेब',en:'Apple'},               category:'fruits', price:160, unit:'kg', emoji:'🍎' },
  { id:'f2',  name:{mr:'केळे',hi:'केला',en:'Banana'},                category:'fruits', price:50, unit:'dozen', emoji:'🍌' },
  { id:'f3',  name:{mr:'चिकू',hi:'चीकू',en:'Chiku'},                category:'fruits', price:70, unit:'kg', emoji:'🟤' },
  { id:'f4',  name:{mr:'डाळिंब',hi:'अनार',en:'Pomegranate'},        category:'fruits', price:140, unit:'kg', emoji:'🫐' },
  { id:'f5',  name:{mr:'अननस',hi:'अनानास',en:'Pineapple'},          category:'fruits', price:60, unit:'pc', emoji:'🍍' },
  { id:'f6',  name:{mr:'तरबूज',hi:'तरबूज',en:'Watermelon'},          category:'fruits', price:35, unit:'kg', emoji:'🍉' },
  { id:'f7',  name:{mr:'संत्रे',hi:'संतरा',en:'Orange'},             category:'fruits', price:90, unit:'kg', emoji:'🍊' },
  { id:'f8',  name:{mr:'ड्रॅगन फ्रूट',hi:'ड्रैगन फ्रूट',en:'Dragon Fruit'}, category:'fruits', price:180, unit:'kg', emoji:'🐉' },
  { id:'f9',  name:{mr:'आंबा',hi:'आम',en:'Mango'},                  category:'fruits', price:220, unit:'kg', emoji:'🥭' },
  { id:'f10', name:{mr:'बोर',hi:'बेर',en:'Bor (Indian Jujube)'},     category:'fruits', price:60, unit:'kg', emoji:'🔴' },
  { id:'f11', name:{mr:'पेरू',hi:'अमरूद',en:'Guava'},               category:'fruits', price:70, unit:'kg', emoji:'🍐' },
  { id:'f12', name:{mr:'नारळ पाणी',hi:'नारियल पानी',en:'Tender Coconut'}, category:'fruits', price:55, unit:'pc', emoji:'🥥' },
  { id:'f13', name:{mr:'स्ट्रॉबेरी',hi:'स्ट्रॉबेरी',en:'Strawberry'},category:'fruits', price:190, unit:'pack', emoji:'🍓' },
  { id:'f14', name:{mr:'पिअर',hi:'नाशपाती',en:'Pear'},              category:'fruits', price:150, unit:'kg', emoji:'🍐' },
  { id:'f15', name:{mr:'मोसंबी',hi:'मौसम्बी',en:'Mosambi (Sweet Lime)'}, category:'fruits', price:85, unit:'kg', emoji:'🍈' },
];

export const defaultProductsList: VegetableItem[] = products;

// Default Admin Account (No insecure dummy demo users)
export const defaultUsers: User[] = [
  {
    id: 'admin_primary',
    username: 'admin',
    password: 'admin123',
    name: 'वैभव फ्रुट & व्हेजीटेबल सप्लायर (Admin)',
    phone: '9876543210',
    email: '',
    role: 'admin',
    status: 'active',
    hotelName: 'वैभव फ्रुट & व्हेजीटेबल सप्लायर',
    address: 'तालुका मानवत जिल्हा परभणी',
    createdAt: Date.now() - 30 * 86400000
  }
];

export interface OrderTimeLock {
  enabled: boolean;
  startTime: string; // "06:00"
  endTime: string;   // "23:59"
  customMessage?: string;
}

export interface ShopSettings {
  name: string;
  subtitle: string;
  address: string;
  phone: string;
  phone2?: string;
  upiId?: string;
  qrCodeUrl?: string;
  orderTimeLock?: OrderTimeLock;
}

export const defaultShopSettings: ShopSettings = {
  name: 'वैभव फ्रुट & व्हेजीटेबल सप्लायर',
  subtitle: 'ताजा भाजीपाला, इंग्लिश व्हेजिटेबल्स व फळे अधिकृत पुरवठादार',
  address: 'तालुका मानवत जिल्हा परभणी',
  phone: '९८७६५४३२१०',
  phone2: '९८२२००११२२',
  upiId: 'vaibhav@upi',
  qrCodeUrl: '',
  orderTimeLock: {
    enabled: true,
    startTime: '18:00',
    endTime: '23:59',
    customMessage: '',
  },
};

export const COMMON_UNITS = [
  { value: 'kg', label: { mr: 'किलो (kg)', hi: 'किलो (kg)', en: 'kg (Kilogram)' }, short: { mr: 'किलो', hi: 'किलो', en: 'kg' } },
  { value: 'bunch', label: { mr: 'जुडी / जोडी (Bunch)', hi: 'जोड़ी / गुच्छा (Bunch)', en: 'Bunch (जुडी)' }, short: { mr: 'जुडी', hi: 'जोड़ी', en: 'bunch' } },
  { value: 'piece', label: { mr: 'नग / Piece (pc)', hi: 'नग / Piece (pc)', en: 'Piece / नग' }, short: { mr: 'नग', hi: 'नग', en: 'pc' } },
  { value: 'dozen', label: { mr: 'डझन (Dozen)', hi: 'दर्जन (Dozen)', en: 'Dozen (डझन)' }, short: { mr: 'डझन', hi: 'दर्जन', en: 'dozen' } },
  { value: 'pack', label: { mr: 'पॅक (Pack)', hi: 'पैक (Pack)', en: 'Pack (पॅक)' }, short: { mr: 'पॅक', hi: 'पैक', en: 'pack' } },
  { value: 'box', label: { mr: 'बॉक्स / खोका (Box)', hi: 'बॉक्स (Box)', en: 'Box' }, short: { mr: 'बॉक्स', hi: 'बॉक्स', en: 'box' } },
  { value: 'bag', label: { mr: 'पोते / पिशवी (Bag)', hi: 'बोरी / थैली (Bag)', en: 'Bag / Sack' }, short: { mr: 'पोते', hi: 'बोरी', en: 'bag' } },
  { value: 'gram', label: { mr: 'ग्रॅम (Gram)', hi: 'ग्राम (Gram)', en: 'Gram (gm)' }, short: { mr: 'ग्रॅम', hi: 'ग्राम', en: 'gm' } },
];

export function getMarathiUnit(unit: string, lang: Language = 'mr'): string {
  if (!unit) return lang === 'mr' ? 'किलो' : 'kg';
  const clean = unit.trim().toLowerCase();
  if (clean === 'kg' || clean === 'किलो') return lang === 'mr' ? 'किलो' : lang === 'hi' ? 'किलो' : 'kg';
  if (clean === 'bunch' || clean === 'जोडी' || clean === 'जुडी' || clean === 'जोड़ी') return lang === 'mr' ? 'जुडी' : lang === 'hi' ? 'जोड़ी' : 'bunch';
  if (clean === 'piece' || clean === 'pc' || clean === 'नग' || clean === 'pcs') return lang === 'mr' ? 'नग' : lang === 'hi' ? 'नग' : 'pc';
  if (clean === 'dozen' || clean === 'डझन' || clean === 'दर्जन') return lang === 'mr' ? 'डझन' : lang === 'hi' ? 'दर्जन' : 'dozen';
  if (clean === 'pack' || clean === 'पॅक' || clean === 'पैक') return lang === 'mr' ? 'पॅक' : lang === 'hi' ? 'पैक' : 'pack';
  if (clean === 'box' || clean === 'बॉक्स') return lang === 'mr' ? 'बॉक्स' : lang === 'hi' ? 'बॉक्स' : 'box';
  if (clean === 'bag' || clean === 'पोते' || clean === 'बोरी') return lang === 'mr' ? 'पोते' : lang === 'hi' ? 'बोरी' : 'bag';
  if (clean === 'gram' || clean === 'gm' || clean === 'ग्रॅम' || clean === 'ग्राम') return lang === 'mr' ? 'ग्रॅम' : lang === 'hi' ? 'ग्राम' : 'gm';
  
  const match = COMMON_UNITS.find(u => u.value === unit || u.short.mr === unit || u.short.hi === unit || u.short.en === unit);
  if (match) return match.short[lang] || match.short.mr;
  return unit;
}

let dbOnline = false;
export function isDbOnline() { return dbOnline; }

// ═══════════════════════════════════════════
// FIRESTORE SYNC & OPERATIONS
// ═══════════════════════════════════════════

// Fetch or seed users from Firestore
export async function fetchUsers(): Promise<User[]> {
  try {
    const colRef = collection(db, 'users');
    const snapshot = await getDocs(colRef);
    dbOnline = true;

    if (!snapshot.empty) {
      const fetched: User[] = [];
      snapshot.forEach(docSnap => {
        const data = docSnap.data() as User;
        // Clean up legacy demo accounts if present in Firestore
        if (docSnap.id === 'user1' || docSnap.id === 'user2' || docSnap.id === 'user3') {
          deleteDoc(doc(db, 'users', docSnap.id)).catch(() => {});
        } else if (docSnap.id === 'admin_primary' || data.role === 'admin') {
          // Keep admin email blank as requested
          fetched.push({ ...data, id: docSnap.id, email: '' });
        } else {
          fetched.push({ ...data, id: docSnap.id });
        }
      });
      console.log('✅ Firestore fetched users count:', fetched.length);
      saveUsersLocal(fetched);
      return fetched;
    }

    // Seed default admin if empty
    console.log('🌱 Seeding initial admin to Firestore...');
    for (const u of defaultUsers) {
      await setDoc(doc(db, 'users', u.id), u);
    }
    saveUsersLocal(defaultUsers);
    return defaultUsers;
  } catch (error) {
    console.warn('⚠️ Firestore fetchUsers failed, using local cache:', error);
    dbOnline = false;
    return getStoredUsersLocal();
  }
}

export async function saveUserDB(user: User): Promise<boolean> {
  try {
    const userDocRef = doc(db, 'users', user.id);
    await setDoc(userDocRef, {
      ...user,
      createdAt: user.createdAt || Date.now(),
      status: user.status || 'active'
    }, { merge: true });
    dbOnline = true;
    console.log('✅ User saved to Firestore successfully:', user.username);
    return true;
  } catch (error) {
    console.warn('Firestore saveUserDB fallback to local storage:', error);
    return false;
  }
}

export async function deleteUserDB(userId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', userId));
    console.log('✅ User deleted from Firestore:', userId);
  } catch (error) {
    console.warn('Firestore deleteUserDB error:', error);
  }
}

// Fetch orders from Firestore (with secure role & ownership filtering)
export async function fetchOrders(userId?: string, isAdmin?: boolean): Promise<Order[]> {
  try {
    const colRef = collection(db, 'orders');
    let q;
    if (isAdmin) {
      q = colRef;
    } else if (userId) {
      q = query(colRef, where('userId', '==', userId));
    } else {
      return getStoredOrdersLocal();
    }

    const snapshot = await getDocs(q);
    dbOnline = true;

    if (!snapshot.empty) {
      const orders: Order[] = [];
      snapshot.forEach(docSnap => {
        const data = docSnap.data() as Order;
        orders.push({ ...data, id: docSnap.id });
      });
      orders.sort((a, b) => b.createdAt - a.createdAt);
      saveOrdersLocal(orders);
      return orders;
    }

    return getStoredOrdersLocal();
  } catch (error) {
    console.warn('⚠️ Firestore fetchOrders failed, using local cache:', error);
    dbOnline = false;
    return getStoredOrdersLocal();
  }
}

export async function saveOrderDB(order: Order): Promise<void> {
  try {
    const orderDocRef = doc(db, 'orders', order.id);
    await setDoc(orderDocRef, order);
    dbOnline = true;
    console.log('✅ Order saved to Firestore:', order.id);
  } catch (error) {
    console.warn('Firestore saveOrderDB error:', error);
  }
}

export async function updateOrderDB(order: Order): Promise<void> {
  try {
    const orderDocRef = doc(db, 'orders', order.id);
    await setDoc(orderDocRef, order, { merge: true });
    console.log('✅ Order updated in Firestore:', order.id);
  } catch (error) {
    console.warn('Firestore updateOrderDB error:', error);
  }
}

// Real-time Firestore Listeners (Secured per User Role)
export function subscribeOrders(onUpdate: (orders: Order[]) => void, userId?: string, isAdmin?: boolean) {
  try {
    const colRef = collection(db, 'orders');
    let q;
    if (isAdmin) {
      q = colRef;
    } else if (userId) {
      q = query(colRef, where('userId', '==', userId));
    } else {
      return () => {};
    }

    return onSnapshot(q, (snapshot) => {
      const orders: Order[] = [];
      snapshot.forEach(docSnap => {
        const data = docSnap.data() as Order;
        orders.push({ ...data, id: docSnap.id });
      });
      orders.sort((a, b) => b.createdAt - a.createdAt);
      saveOrdersLocal(orders);
      onUpdate(orders);
    }, (err) => {
      console.warn('Orders snapshot listener error:', err);
    });
  } catch (e) {
    console.warn('subscribeOrders listener setup failed:', e);
    return () => {};
  }
}

export function subscribeUsers(onUpdate: (users: User[]) => void, isAdmin?: boolean) {
  try {
    if (!isAdmin) {
      return () => {};
    }
    const colRef = collection(db, 'users');
    return onSnapshot(colRef, (snapshot) => {
      const users: User[] = [];
      snapshot.forEach(docSnap => {
        const data = docSnap.data() as User;
        if (docSnap.id !== 'user1' && docSnap.id !== 'user2' && docSnap.id !== 'user3') {
          users.push({ ...data, id: docSnap.id });
        }
      });
      // Ensure admin primary is preserved
      if (!users.some(u => u.role === 'admin' || u.username === 'admin')) {
        users.unshift(defaultUsers[0]);
      }
      // Merge with any freshly created local users
      const localUsers = getStoredUsersLocal();
      for (const loc of localUsers) {
        if (!users.some(u => u.id === loc.id || u.username.toLowerCase() === loc.username.toLowerCase())) {
          users.push(loc);
        }
      }
      saveUsersLocal(users);
      onUpdate(users);
    }, (err) => {
      console.warn('Users snapshot listener error:', err);
    });
  } catch (e) {
    console.warn('subscribeUsers listener setup failed:', e);
    return () => {};
  }
}

// ═══════════════════════════════════════════
// SHOP SETTINGS & QR CODE FIRESTORE SYNC
// ═══════════════════════════════════════════
export async function fetchShopSettings(): Promise<ShopSettings> {
  try {
    const docRef = doc(db, 'settings', 'shop_config');
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const data = snap.data() as ShopSettings;
      const merged = { ...defaultShopSettings, ...data };
      saveShopSettingsLocal(merged);
      return merged;
    }
    // Seed default if empty
    await setDoc(docRef, defaultShopSettings);
    saveShopSettingsLocal(defaultShopSettings);
    return defaultShopSettings;
  } catch (error) {
    console.warn('⚠️ Firestore fetchShopSettings failed, using local cache:', error);
    return getStoredShopSettingsLocal();
  }
}

export async function saveShopSettingsDB(settings: ShopSettings): Promise<void> {
  saveShopSettingsLocal(settings);
  try {
    const docRef = doc(db, 'settings', 'shop_config');
    await setDoc(docRef, settings, { merge: true });
    console.log('✅ Shop settings saved to Firestore');
  } catch (error) {
    console.warn('Firestore saveShopSettingsDB error:', error);
  }
}

export function subscribeShopSettings(onUpdate: (settings: ShopSettings) => void) {
  try {
    const docRef = doc(db, 'settings', 'shop_config');
    return onSnapshot(docRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data() as ShopSettings;
        const merged = { ...defaultShopSettings, ...data };
        saveShopSettingsLocal(merged);
        onUpdate(merged);
      }
    }, (err) => {
      console.warn('ShopSettings snapshot error:', err);
    });
  } catch (e) {
    console.warn('subscribeShopSettings failed:', e);
    return () => {};
  }
}

export function getStoredShopSettingsLocal(): ShopSettings {
  const stored = localStorage.getItem('vmp_shop_settings');
  if (stored) {
    try {
      const parsed = JSON.parse(stored);
      return { ...defaultShopSettings, ...parsed };
    } catch { /* ignore */ }
  }
  return defaultShopSettings;
}

export function saveShopSettingsLocal(settings: ShopSettings) {
  localStorage.setItem('vmp_shop_settings', JSON.stringify(settings));
}

// ═══════════════════════════════════════════
// DYNAMIC PRODUCTS & UNITS FIRESTORE SYNC
// ═══════════════════════════════════════════
export function getStoredProductsLocal(): VegetableItem[] {
  const stored = localStorage.getItem('vmp_custom_products');
  if (stored) {
    try {
      const parsed = JSON.parse(stored) as VegetableItem[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        // Merge missing default products if any
        const existingIds = new Set(parsed.map(p => p.id));
        const missing = products.filter(p => !existingIds.has(p.id));
        return [...parsed, ...missing];
      }
    } catch { /* ignore */ }
  }
  return [...products];
}

export function getStoredProducts(): VegetableItem[] {
  return getStoredProductsLocal();
}

export function saveProductsLocal(items: VegetableItem[]) {
  localStorage.setItem('vmp_custom_products', JSON.stringify(items));
}

export async function fetchProducts(): Promise<VegetableItem[]> {
  try {
    const docRef = doc(db, 'settings', 'products_catalog');
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const data = snap.data();
      if (data && Array.isArray(data.items) && data.items.length > 0) {
        const fetched = data.items as VegetableItem[];
        const existingIds = new Set(fetched.map(p => p.id));
        const missing = products.filter(p => !existingIds.has(p.id));
        const combined = [...fetched, ...missing];
        saveProductsLocal(combined);
        return combined;
      }
    }
    // Seed initial products
    await setDoc(docRef, { items: products, updatedAt: Date.now() });
    saveProductsLocal(products);
    return [...products];
  } catch (error) {
    console.warn('⚠️ Firestore fetchProducts failed, using local cache:', error);
    return getStoredProductsLocal();
  }
}

export async function saveProductsDB(items: VegetableItem[]): Promise<void> {
  saveProductsLocal(items);
  try {
    const docRef = doc(db, 'settings', 'products_catalog');
    await setDoc(docRef, { items, updatedAt: Date.now() });
    console.log('✅ Products catalog saved to Firestore (count:', items.length, ')');
  } catch (error) {
    console.warn('Firestore saveProductsDB error:', error);
  }
}

export function subscribeProducts(onUpdate: (items: VegetableItem[]) => void) {
  try {
    const docRef = doc(db, 'settings', 'products_catalog');
    return onSnapshot(docRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data && Array.isArray(data.items)) {
          const fetched = data.items as VegetableItem[];
          const existingIds = new Set(fetched.map(p => p.id));
          const missing = products.filter(p => !existingIds.has(p.id));
          const combined = [...fetched, ...missing];
          saveProductsLocal(combined);
          onUpdate(combined);
        }
      }
    }, (err) => {
      console.warn('Products snapshot error:', err);
    });
  } catch (e) {
    console.warn('subscribeProducts failed:', e);
    return () => {};
  }
}

export async function updateProductUnitDB(productId: string, newUnit: string): Promise<VegetableItem[]> {
  const current = getStoredProductsLocal();
  const updated = current.map(item => item.id === productId ? { ...item, unit: newUnit } : item);
  await saveProductsDB(updated);
  return updated;
}

export async function updateProductDB(product: VegetableItem): Promise<VegetableItem[]> {
  const current = getStoredProductsLocal();
  const updated = current.map(item => item.id === product.id ? product : item);
  await saveProductsDB(updated);
  return updated;
}

export async function addProductDB(product: VegetableItem): Promise<VegetableItem[]> {
  const current = getStoredProductsLocal();
  const updated = [product, ...current];
  await saveProductsDB(updated);
  return updated;
}

export async function deleteProductDB(productId: string): Promise<VegetableItem[]> {
  const current = getStoredProductsLocal();
  const updated = current.filter(item => item.id !== productId);
  await saveProductsDB(updated);
  return updated;
}

export async function resetProductsToDefaultDB(): Promise<VegetableItem[]> {
  await saveProductsDB([...products]);
  return [...products];
}

// ═══════════════════════════════════════════
// LOCAL STORAGE CACHING
// ═══════════════════════════════════════════
const DATA_VERSION = '8';
function checkVersion() {
  if (localStorage.getItem('vmp_version') !== DATA_VERSION) {
    localStorage.removeItem('vmp_users');
    localStorage.removeItem('vmp_orders');
    localStorage.removeItem('vmp_groups');
    localStorage.setItem('vmp_version', DATA_VERSION);
  }
}
checkVersion();

export function getStoredUsersLocal(): User[] {
  const stored = localStorage.getItem('vmp_users');
  if (stored) {
    try {
      const parsed = JSON.parse(stored) as User[];
      // Ensure admin has password set and email is blank
      const withAdmin = parsed.map(u => {
        if (u.role === 'admin') {
          return { ...u, password: u.password || 'admin123', email: '' };
        }
        return u;
      });
      return withAdmin;
    } catch { /* ignore */ }
  }
  localStorage.setItem('vmp_users', JSON.stringify(defaultUsers));
  return defaultUsers;
}

export function getStoredUsers(): User[] {
  return getStoredUsersLocal();
}

export function saveUsersLocal(users: User[]) {
  localStorage.setItem('vmp_users', JSON.stringify(users));
}

export function saveUsers(users: User[]) {
  saveUsersLocal(users);
}

export function getStoredOrdersLocal(): Order[] {
  const stored = localStorage.getItem('vmp_orders');
  if (stored) {
    try { return JSON.parse(stored); } catch { /* ignore */ }
  }
  return [];
}

export function getStoredOrders(): Order[] {
  return getStoredOrdersLocal();
}

export function saveOrdersLocal(orders: Order[]) {
  localStorage.setItem('vmp_orders', JSON.stringify(orders));
}

export function saveOrders(orders: Order[]) {
  saveOrdersLocal(orders);
}

export function generateOrderId(): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.floor(Math.random() * 900 + 100);
  return `FVK-${ts}-${rand}`;
}

export function formatDate(dateStr: string): string {
  try {
    return new Date(dateStr).toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' });
  } catch {
    return dateStr;
  }
}

export function getTodayStr(): string {
  return new Date().toISOString().split('T')[0];
}

// Order Window / Time Lock based on ShopSettings (Default: 06:00 to 23:59)
export function isOrderWindowOpen(customSettings?: ShopSettings): boolean {
  // Check override from localStorage if set by admin
  const override = localStorage.getItem('vmp_order_window_override');
  if (override === 'open') return true;
  if (override === 'closed') return false;

  const s = customSettings || getStoredShopSettingsLocal();
  const lock = s?.orderTimeLock || defaultShopSettings.orderTimeLock;
  if (!lock || lock.enabled === false) {
    return true; // time lock is disabled, always open
  }

  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  const [startH, startM] = (lock.startTime || '18:00').split(':').map(Number);
  const [endH, endM] = (lock.endTime || '23:59').split(':').map(Number);

  const startMinutes = (isNaN(startH) ? 18 : startH) * 60 + (isNaN(startM) ? 0 : startM);
  const endMinutes = (isNaN(endH) ? 23 : endH) * 60 + (isNaN(endM) ? 59 : endM);

  if (startMinutes <= endMinutes) {
    return currentMinutes >= startMinutes && currentMinutes <= endMinutes;
  } else {
    // Overnight window (e.g. 18:00 to 02:00)
    return currentMinutes >= startMinutes || currentMinutes <= endMinutes;
  }
}

export function formatTime12h(timeStr: string, lang: Language = 'mr'): string {
  if (!timeStr) return '';
  const [hStr, mStr] = timeStr.split(':');
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr || '0', 10);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const minStr = m < 10 ? `0${m}` : `${m}`;
  if (lang === 'mr') {
    const period = h < 12 ? 'सकाळी' : h < 16 ? 'दुपारी' : h < 20 ? 'संध्याकाळी' : 'रात्री';
    return `${period} ${h12}:${minStr}`;
  }
  if (lang === 'hi') {
    const period = h < 12 ? 'सुबह' : h < 16 ? 'दोपहर' : h < 20 ? 'शाम' : 'रात';
    return `${period} ${h12}:${minStr}`;
  }
  return `${h12}:${minStr} ${h >= 12 ? 'PM' : 'AM'}`;
}

export function getOrderWindowMessage(lang: Language, customSettings?: ShopSettings): string {
  const s = customSettings || getStoredShopSettingsLocal();
  const lock = s?.orderTimeLock || defaultShopSettings.orderTimeLock;
  if (lock?.customMessage && lock.customMessage.trim()) {
    return lock.customMessage.trim();
  }
  const start = formatTime12h(lock?.startTime || '18:00', lang);
  const end = formatTime12h(lock?.endTime || '23:59', lang);

  if (lang === 'mr') return `⏰ ऑर्डर स्वीकारण्याची वेळ ${start} ते ${end} पर्यंत आहे.`;
  if (lang === 'hi') return `⏰ ऑर्डर स्वीकार करने का समय ${start} से ${end} तक है।`;
  return `⏰ Order acceptance window is ${start} to ${end}.`;
}

export function getStoredGroups(): UserGroup[] {
  const stored = localStorage.getItem('vmp_groups');
  if (stored) {
    try { return JSON.parse(stored); } catch { /* ignore */ }
  }
  return [];
}

export function saveGroups(groups: UserGroup[]) {
  localStorage.setItem('vmp_groups', JSON.stringify(groups));
}

export function getItemCategory(itemId: string): 'vegetables' | 'englishVegetables' | 'fruits' {
  const product = products.find(p => p.id === itemId);
  return product?.category || 'vegetables';
}

export function getUserPrice(userId: string, itemId: string, groups: UserGroup[]): number | null {
  const user = getStoredUsers().find(u => u.id === userId);
  if (!user?.groupId) return null;
  const group = groups.find(g => g.id === user.groupId);
  if (!group) return null;
  return group.customPrices[itemId] ?? null;
}

// ═══════════════════════════════════════════
// PASSWORD RESET (OTP-based with Firestore)
// ═══════════════════════════════════════════
export interface ResetResult {
  success: boolean;
  code?: string;
  email?: string;
  message: string;
}

export async function requestPasswordReset(usernameOrEmail: string): Promise<ResetResult> {
  const users = await fetchUsers();
  const user = users.find(x =>
    x.username?.toLowerCase() === usernameOrEmail.toLowerCase() ||
    x.email?.toLowerCase() === usernameOrEmail.toLowerCase()
  );

  if (!user) {
    return { success: false, message: 'User not found with that username or email' };
  }

  const code = Math.floor(100000 + Math.random() * 900000).toString();
  const expiry = Date.now() + 10 * 60 * 1000; // 10 minutes

  try {
    await setDoc(doc(db, 'passwordResets', user.username), {
      code,
      expiry,
      userId: user.id
    });
  } catch (e) {
    console.warn('Firestore reset save error, saving locally:', e);
  }

  localStorage.setItem(`vmp_reset_${user.username}`, JSON.stringify({ code, expiry, userId: user.id }));
  return { success: true, code, email: user.email, message: 'Reset code generated successfully' };
}

export async function verifyResetCode(username: string, code: string): Promise<{ valid: boolean; userId?: string; message: string }> {
  try {
    const snap = await getDoc(doc(db, 'passwordResets', username));
    if (snap.exists()) {
      const data = snap.data();
      if (Date.now() > data.expiry) return { valid: false, message: 'Code expired — request a new one' };
      if (String(data.code) !== String(code).trim()) return { valid: false, message: 'Invalid verification code' };
      return { valid: true, userId: data.userId, message: 'Code verified' };
    }
  } catch { /* fallback below */ }

  const stored = localStorage.getItem(`vmp_reset_${username}`);
  if (stored) {
    try {
      const data = JSON.parse(stored);
      if (Date.now() > data.expiry) return { valid: false, message: 'Code expired' };
      if (String(data.code) !== String(code).trim()) return { valid: false, message: 'Invalid code' };
      return { valid: true, userId: data.userId, message: 'Code verified' };
    } catch { /* ignore */ }
  }

  return { valid: false, message: 'No reset request found' };
}

export async function resetPasswordWithCode(username: string, code: string, newPassword: string): Promise<ResetResult> {
  if (newPassword.length < 4) {
    return { success: false, message: 'Password must be at least 4 characters' };
  }

  const verify = await verifyResetCode(username, code);
  if (!verify.valid) return { success: false, message: verify.message };

  const users = await fetchUsers();
  const user = users.find(x => x.username === username);
  if (!user) return { success: false, message: 'User not found' };

  const updated: User = { ...user, password: newPassword };
  await saveUserDB(updated);

  const localUsers = getStoredUsers().map(x => x.id === user.id ? updated : x);
  saveUsersLocal(localUsers);

  try {
    await deleteDoc(doc(db, 'passwordResets', username));
  } catch { /* ignore */ }
  localStorage.removeItem(`vmp_reset_${username}`);

  return { success: true, message: 'Password reset successfully!' };
}
