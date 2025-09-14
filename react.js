import React, { useState, useEffect } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, doc, setDoc, collection, query, orderBy, onSnapshot, deleteDoc } from 'firebase/firestore';
import { PieChart, Pie, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend, ResponsiveContainer, Cell } from 'recharts';

// Icons from Lucide React
import {
  Wallet,
  ArrowUpCircle,
  ArrowDownCircle,
  PlusCircle,
  Trash,
  User,
  LogOut,
  ChevronDown,
  ChevronUp,
  Edit,
  Save,
  Trash2
} from 'lucide-react';

const firebaseConfig = {
  apiKey: "AIzaSyDqYtj6vVf3THh5-8ZFS__Raoq3uN9laR0",
  authDomain: "uangku-efebd.firebaseapp.com",
  projectId: "uangku-efebd",
  storageBucket: "uangku-efebd.firebasestorage.app",
  messagingSenderId: "791273825790",
  appId: "1:791273825790:web:2b0dff770cb4b4f406ccaf",
  measurementId: "G-LK69WKWC7Z"
};

const appId = firebaseConfig.projectId;

const COLORS = ['#8884d8', '#82ca9d', '#ffc658', '#ff8042', '#0088fe', '#00c49f', '#ffbb28'];
const categories = ['Makanan', 'Transportasi', 'Tagihan', 'Hiburan', 'Belanja', 'Kesehatan', 'Lain-lain'];

const App = () => {
  // Firebase state
  const [db, setDb] = useState(null);
  const [auth, setAuth] = useState(null);
  const [userId, setUserId] = useState(null);
  const [loading, setLoading] = useState(true);

  // Auth state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoginView, setIsLoginView] = useState(true);
  const [authError, setAuthError] = useState('');

  // App state
  const [transactions, setTransactions] = useState([]);
  const [newTransaction, setNewTransaction] = useState({
    description: '',
    amount: '',
    type: 'pemasukan',
    category: 'Lain-lain'
  });
  const [formattedAmount, setFormattedAmount] = useState('');
  const [balance, setBalance] = useState(0);
  const [totalIncome, setTotalIncome] = useState(0);
  const [totalExpense, setTotalExpense] = useState(0);
  const [monthlySummary, setMonthlySummary] = useState({});
  const [categorySummary, setCategorySummary] = useState([]);
  const [monthlyChartData, setMonthlyChartData] = useState([]);
  const [expandedMonth, setExpandedMonth] = useState(null);

  // Editing state
  const [editingTransaction, setEditingTransaction] = useState(null);
  const [editForm, setEditForm] = useState(null);

  // Initialize Firebase and set up auth listener
  useEffect(() => {
    try {
      const app = initializeApp(firebaseConfig);
      const dbInstance = getFirestore(app);
      const authInstance = getAuth(app);
      setDb(dbInstance);
      setAuth(authInstance);

      onAuthStateChanged(authInstance, (user) => {
        if (user) {
          setUserId(user.uid);
        } else {
          setUserId(null);
        }
        setLoading(false);
      });
    } catch (e) {
      console.error("Firebase initialization failed:", e);
      setLoading(false);
      setAuthError("Gagal menginisialisasi Firebase. Periksa konfigurasi.");
    }
  }, []);

  // Handle data fetching and saving with Firestore
  useEffect(() => {
    if (!db || !userId) return;

    // Fetch transactions
    const transactionCollectionRef = collection(db, `artifacts/${appId}/users/${userId}/transactions`);
    const qTransactions = query(transactionCollectionRef, orderBy('createdAt', 'desc'));

    const unsubscribeTransactions = onSnapshot(qTransactions, (snapshot) => {
      const fetchedTransactions = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setTransactions(fetchedTransactions);
    }, (error) => {
      console.error("Error fetching transactions:", error);
    });

    return () => {
      unsubscribeTransactions();
    };
  }, [db, userId]);

  // Recalculate balance, monthly, and category summary whenever transactions change
  useEffect(() => {
    let income = 0;
    let expense = 0;
    const monthlyData = {};
    const categoryData = {};

    transactions.forEach((t) => {
      const amount = parseFloat(t.amount);
      if (t.type === 'pemasukan') {
        income += amount;
      } else {
        expense += amount;
        const category = t.category || 'Lain-lain';
        categoryData[category] = (categoryData[category] || 0) + amount;
      }

      const month = t.date;
      if (!monthlyData[month]) {
        monthlyData[month] = {
          totalIncome: 0,
          totalExpense: 0,
          transactions: []
        };
      }
      if (t.type === 'pemasukan') {
        monthlyData[month].totalIncome += amount;
      } else {
        monthlyData[month].totalExpense += amount;
      }
      monthlyData[month].transactions.push(t);
    });

    setTotalIncome(income);
    setTotalExpense(expense);
    setBalance(income - expense);
    setMonthlySummary(monthlyData);

    const formattedCategoryData = Object.keys(categoryData).map(key => ({
      name: key,
      value: categoryData[key]
    }));
    setCategorySummary(formattedCategoryData);

    const sortedMonths = Object.keys(monthlyData).sort();
    const formattedMonthlyChartData = sortedMonths.map(month => ({
      name: formatMonth(month),
      Pemasukan: monthlyData[month].totalIncome,
      Pengeluaran: monthlyData[month].totalExpense
    }));
    setMonthlyChartData(formattedMonthlyChartData);

  }, [transactions]);

  // Handle login and signup logic
  const handleAuth = async (e) => {
    e.preventDefault();
    setAuthError('');
    if (!auth) return;

    try {
      if (isLoginView) {
        await signInWithEmailAndPassword(auth, email, password);
      } else {
        await createUserWithEmailAndPassword(auth, email, password);
      }
    } catch (error) {
      if (error.code === 'auth/email-already-in-use') {
        setAuthError('Email ini sudah terdaftar. Silakan masuk.');
      } else {
        setAuthError(error.message);
      }
    }
  };

  const handleLogout = async () => {
    if (auth) {
      await signOut(auth);
    }
  };

  // Handle adding a new transaction
  const handleAddTransaction = async (e) => {
    e.preventDefault();
    if (!newTransaction.description || !newTransaction.amount || !db || !userId) {
      return;
    }

    try {
      const transactionData = {
        ...newTransaction,
        amount: parseFloat(newTransaction.amount),
        date: new Date().toISOString().substring(0, 7),
        createdAt: new Date().toISOString()
      };
      const transactionCollectionRef = collection(db, `artifacts/${appId}/users/${userId}/transactions`);
      await setDoc(doc(transactionCollectionRef), transactionData);
      setNewTransaction({ description: '', amount: '', type: 'pemasukan', category: 'Lain-lain' });
      setFormattedAmount('');
    } catch (e) {
      console.error("Error adding transaction:", e);
    }
  };

  // Handle deleting a transaction
  const handleDeleteTransaction = async (transactionId) => {
    if (!db || !userId) return;
    try {
      const transactionDocRef = doc(db, `artifacts/${appId}/users/${userId}/transactions`, transactionId);
      await deleteDoc(transactionDocRef);
    } catch (e) {
      console.error("Error deleting transaction:", e);
    }
  };

  // Handle editing a transaction
  const handleEditClick = (transaction) => {
    setEditingTransaction(transaction);
    setEditForm({ ...transaction, amount: transaction.amount.toString() });
  };

  const handleUpdateTransaction = async (e) => {
    e.preventDefault();
    if (!editForm.description || !editForm.amount || !db || !userId) {
      return;
    }
    try {
      const updatedData = {
        ...editForm,
        amount: parseFloat(editForm.amount),
      };
      const transactionDocRef = doc(db, `artifacts/${appId}/users/${userId}/transactions`, editingTransaction.id);
      await setDoc(transactionDocRef, updatedData);
      setEditingTransaction(null);
      setEditForm(null);
    } catch (e) {
      console.error("Error updating transaction:", e);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setNewTransaction((prev) => ({ ...prev, [name]: value }));
  };

  const handleAmountChange = (e) => {
    const rawValue = e.target.value;
    const cleanedValue = rawValue.replace(/[^\d]/g, '');
    const formatted = new Intl.NumberFormat('id-ID').format(cleanedValue);
    setFormattedAmount(formatted);
    setNewTransaction((prev) => ({ ...prev, amount: cleanedValue }));
  };

  const handleEditFormChange = (e) => {
    const { name, value } = e.target;
    setEditForm((prev) => ({ ...prev, [name]: value }));
  };

  const formatRupiah = (amount) => {
    if (typeof amount !== 'number') return 'Rp0';
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0
    }).format(amount);
  };

  const formatMonth = (monthStr) => {
    if (!monthStr) return '';
    const [year, month] = monthStr.split('-');
    const date = new Date(year, month - 1, 1);
    return date.toLocaleString('id-ID', { month: 'short', year: 'numeric' });
  };

  const formatDateTime = (isoString) => {
    const date = new Date(isoString);
    const options = {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    };
    return date.toLocaleString('id-ID', options);
  };

  const toggleMonth = (month) => {
    setExpandedMonth(expandedMonth === month ? null : month);
  };

  // Display a loading screen while Firebase initializes
  if (loading) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="text-center text-gray-600">
          <p>Memuat aplikasi...</p>
        </div>
      </div>
    );
  }

  // Authentication view
  if (!userId) {
    return (
      <div className="min-h-screen bg-gray-100 flex flex-col items-center justify-center p-4 antialiased">
        <div className="bg-white rounded-xl shadow-lg w-full max-w-sm p-8 space-y-6">
          <h1 className="text-3xl font-extrabold text-center text-gray-800">
            {isLoginView ? 'Masuk' : 'Daftar'}
          </h1>
          <p className="text-center text-gray-500">
            {isLoginView ? 'Masuk ke akun Anda' : 'Buat akun baru'}
          </p>
          <form onSubmit={handleAuth} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full mt-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full mt-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                required
              />
            </div>
            {authError && <p className="text-red-500 text-sm mt-2">{authError}</p>}
            <button
              type="submit"
              className="w-full px-4 py-3 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700 transition-colors"
            >
              {isLoginView ? 'Masuk' : 'Daftar'}
            </button>
          </form>
          <button
            onClick={() => setIsLoginView(!isLoginView)}
            className="w-full text-blue-600 hover:text-blue-800 transition-colors text-sm font-medium"
          >
            {isLoginView ? 'Belum punya akun? Daftar sekarang' : 'Sudah punya akun? Masuk'}
          </button>
        </div>
      </div>
    );
  }

  // Main financial dashboard
  return (
    <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4 antialiased">
      <div className="bg-white rounded-xl shadow-lg w-full max-w-3xl p-6 md:p-8 space-y-8">
        {/* Header and Logout button */}
        <header className="flex flex-col md:flex-row justify-between items-center text-center md:text-left gap-4">
          <div className="flex-1">
            <h1 className="text-3xl md:text-4xl font-extrabold text-gray-800">
              Aplikasi Keuangan Pribadi
            </h1>
            <p className="mt-1 text-sm text-gray-500">
              Selamat datang, {auth?.currentUser?.email || 'Pengguna'}
            </p>
            <p className="mt-1 text-xs text-gray-400 break-words">
              ID Pengguna: {userId}
            </p>
          </div>
          <div className="flex items-center gap-4">
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 px-4 py-2 bg-red-500 text-white text-sm font-bold rounded-lg hover:bg-red-600 transition-colors"
            >
              <LogOut size={16} /> Keluar
            </button>
          </div>
        </header>

        {/* Balance and Summary */}
        <section className="bg-gray-50 rounded-lg p-6 shadow-inner">
          <div className="flex items-center justify-center gap-2 text-gray-800">
            <Wallet size={24} />
            <h2 className="text-2xl font-bold">Saldo Saat Ini</h2>
          </div>
          <p className="text-4xl font-black text-center mt-2 text-green-600">
            {formatRupiah(balance)}
          </p>
          <div className="grid grid-cols-2 gap-4 mt-6 text-center">
            <div className="p-4 bg-white rounded-lg shadow-sm flex flex-col items-center">
              <ArrowUpCircle className="text-green-500" size={24} />
              <p className="text-sm text-gray-500 mt-1">Pemasukan</p>
              <p className="font-bold text-green-600">
                {formatRupiah(totalIncome)}
              </p>
            </div>
            <div className="p-4 bg-white rounded-lg shadow-sm flex flex-col items-center">
              <ArrowDownCircle className="text-red-500" size={24} />
              <p className="text-sm text-gray-500 mt-1">Pengeluaran</p>
              <p className="font-bold text-red-600">
                {formatRupiah(totalExpense)}
              </p>
            </div>
          </div>
        </section>

        {/* Add Transaction Form */}
        <section>
          <h2 className="text-xl font-bold text-gray-800 mb-4">
            Tambahkan Transaksi Baru
          </h2>
          <form
            onSubmit={handleAddTransaction}
            className="space-y-4 md:space-y-0 md:grid md:grid-cols-4 md:gap-4 items-end"
          >
            <div className="col-span-2">
              <label
                htmlFor="description"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Deskripsi
              </label>
              <input
                type="text"
                id="description"
                name="description"
                value={newTransaction.description}
                onChange={handleInputChange}
                placeholder="Mis: Gaji bulanan, Kopi"
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                required
              />
            </div>
            <div>
              <label
                htmlFor="amount"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Jumlah
              </label>
              <input
                type="text"
                id="amount"
                name="amount"
                value={formattedAmount}
                onChange={handleAmountChange}
                placeholder="0"
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                required
              />
            </div>
            <div>
              <label
                htmlFor="type"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Tipe
              </label>
              <select
                id="type"
                name="type"
                value={newTransaction.type}
                onChange={handleInputChange}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="pemasukan">Pemasukan</option>
                <option value="pengeluaran">Pengeluaran</option>
              </select>
            </div>
            {newTransaction.type === 'pengeluaran' && (
              <div>
                <label
                  htmlFor="category"
                  className="block text-sm font-medium text-gray-700 mb-1"
                >
                  Kategori
                </label>
                <select
                  id="category"
                  name="category"
                  value={newTransaction.category}
                  onChange={handleInputChange}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                >
                  {categories.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="col-span-4 md:col-span-1 mt-4 md:mt-0">
              <button
                type="submit"
                className="w-full flex items-center justify-center gap-2 px-6 py-2 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700 transition-colors"
              >
                <PlusCircle size={20} /> Tambah
              </button>
            </div>
          </form>
        </section>

        {/* Data Visualization Section */}
        <section className="bg-gray-50 rounded-lg p-6 shadow-inner">
          <h2 className="text-xl font-bold text-gray-800 mb-4 text-center">Analisis Keuangan</h2>
          <div className="space-y-8">
            {/* Pie Chart for Expenses */}
            <div>
              <h3 className="text-lg font-semibold text-gray-700 mb-2 text-center">Pengeluaran Berdasarkan Kategori</h3>
              {categorySummary.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={categorySummary}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={100}
                      fill="#8884d8"
                      label
                    >
                      {categorySummary.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value) => formatRupiah(value)} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <p className="text-center text-gray-500">Tidak ada data pengeluaran untuk ditampilkan.</p>
              )}
            </div>

            {/* Bar Chart for Monthly Overview */}
            <div>
              <h3 className="text-lg font-semibold text-gray-700 mb-2 text-center">Pemasukan vs Pengeluaran Bulanan</h3>
              {monthlyChartData.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={monthlyChartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis tickFormatter={(value) => formatRupiah(value)} />
                    <Tooltip formatter={(value) => formatRupiah(value)} />
                    <Legend />
                    <Bar dataKey="Pemasukan" fill="#82ca9d" />
                    <Bar dataKey="Pengeluaran" fill="#ffc658" />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <p className="text-center text-gray-500">Tidak ada data bulanan untuk ditampilkan.</p>
              )}
            </div>
          </div>
        </section>

        {/* Monthly History Section */}
        <section>
          <h2 className="text-xl font-bold text-gray-800 mb-4">
            Riwayat Bulanan
          </h2>
          {Object.keys(monthlySummary).length === 0 ? (
            <p className="text-center text-gray-500">
              Tidak ada data riwayat bulanan.
            </p>
          ) : (
            <div className="space-y-4">
              {Object.keys(monthlySummary).sort().reverse().map((month) => (
                <div key={month} className="bg-gray-50 rounded-lg shadow-sm border border-gray-200">
                  {/* Collapsible header */}
                  <button
                    onClick={() => toggleMonth(month)}
                    className="w-full p-4 flex justify-between items-center text-gray-800 font-semibold hover:bg-gray-100 transition-colors rounded-lg"
                  >
                    <span>{formatMonth(month)}</span>
                    <div className="flex items-center gap-4">
                      <span className="text-green-600">{formatRupiah(monthlySummary[month].totalIncome)}</span>
                      <span className="text-red-600">{formatRupiah(monthlySummary[month].totalExpense)}</span>
                      {expandedMonth === month ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                    </div>
                  </button>

                  {/* Transaction list for the month */}
                  {expandedMonth === month && (
                    <div className="p-4 border-t border-gray-200 space-y-2">
                      {monthlySummary[month].transactions.map((t) => (
                        <div
                          key={t.id}
                          className="flex justify-between items-center p-3 bg-white rounded-lg shadow-sm border border-gray-100"
                        >
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-3">
                              <div
                                className={`p-1 rounded-full ${
                                  t.type === 'pemasukan'
                                    ? 'bg-green-100 text-green-600'
                                    : 'bg-red-100 text-red-600'
                                }`}
                              >
                                {t.type === 'pemasukan' ? (
                                  <ArrowUpCircle size={16} />
                                ) : (
                                  <ArrowDownCircle size={16} />
                                )}
                              </div>
                              <span className="text-gray-800 font-medium text-sm">
                                {t.description} ({t.category || 'Lain-lain'})
                              </span>
                            </div>
                            <span className="text-xs text-gray-500 ml-9">{formatDateTime(t.createdAt)}</span>
                          </div>
                          <div className="flex items-center gap-3">
                            <span
                              className={`font-semibold text-sm ${
                                t.type === 'pemasukan'
                                  ? 'text-green-600'
                                  : 'text-red-600'
                              }`}
                            >
                              {formatRupiah(t.amount)}
                            </span>
                            <div className="flex gap-1">
                              <button
                                onClick={() => handleEditClick(t)}
                                className="text-gray-400 hover:text-blue-500 transition-colors"
                                aria-label="Edit transaksi"
                              >
                                <Edit size={16} />
                              </button>
                              <button
                                onClick={() => handleDeleteTransaction(t.id)}
                                className="text-gray-400 hover:text-red-500 transition-colors"
                                aria-label="Hapus transaksi"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Edit Transaction Modal */}
        {editingTransaction && (
          <div className="fixed inset-0 bg-gray-800 bg-opacity-75 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl shadow-lg w-full max-w-sm p-6 space-y-4">
              <div className="flex justify-between items-center">
                <h2 className="text-xl font-bold text-gray-800">Edit Transaksi</h2>
                <button onClick={() => setEditingTransaction(null)} className="text-gray-500 hover:text-gray-700">
                  <XCircle size={24} />
                </button>
              </div>
              <form onSubmit={handleUpdateTransaction} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700">Deskripsi</label>
                  <input
                    type="text"
                    name="description"
                    value={editForm.description}
                    onChange={handleEditFormChange}
                    className="w-full mt-1 px-4 py-2 border rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Jumlah</label>
                  <input
                    type="number"
                    name="amount"
                    value={editForm.amount}
                    onChange={handleEditFormChange}
                    className="w-full mt-1 px-4 py-2 border rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Tipe</label>
                  <select
                    name="type"
                    value={editForm.type}
                    onChange={handleEditFormChange}
                    className="w-full mt-1 px-4 py-2 border rounded-lg"
                  >
                    <option value="pemasukan">Pemasukan</option>
                    <option value="pengeluaran">Pengeluaran</option>
                  </select>
                </div>
                {editForm.type === 'pengeluaran' && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Kategori</label>
                    <select
                      name="category"
                      value={editForm.category}
                      onChange={handleEditFormChange}
                      className="w-full mt-1 px-4 py-2 border rounded-lg"
                    >
                      {categories.map(cat => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>
                )}
                <button
                  type="submit"
                  className="w-full flex items-center justify-center gap-2 px-6 py-2 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700 transition-colors"
                >
                  <Save size={20} /> Simpan
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default App;
