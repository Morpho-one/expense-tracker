import React, { useState, useEffect, useMemo, useRef } from 'react';
import './index.css' 


// Lucide React Icons for a clean UI
// Syringe is added for PRP, replacing Heart
import { DollarSign, Home, User, Utensils, Zap, Briefcase, PlusCircle, MinusCircle, Loader2, CreditCard, Calendar, TrendingUp, TrendingDown, Upload, X, FileText, Save, Banknote, Trash2, Download, PackageOpen, Dumbbell, Pill, Syringe, Droplet, Flame, Wifi } from 'lucide-react';

// --- MOCK SPREADSHEET API CONFIGURATION (Simulated Database) ---
const SPREADSHEET_KEY = 'MINIMAL_SPREADSHEET_DATA_V2_NESTED'; 
const MOCK_LATENCY = 50; 

const apiGetTransactions = () => {
  return new Promise(resolve => {
    setTimeout(() => {
      try {
        const data = localStorage.getItem(SPREADSHEET_KEY);
        const transactions = data ? JSON.parse(data).map(t => ({
            ...t,
            date: new Date(t.date), 
            timestamp: new Date(t.timestamp)
        })) : [];
        resolve(transactions);
      } catch (e) {
        console.error("Error reading mock spreadsheet data:", e);
        resolve([]);
      }
    }, MOCK_LATENCY);
  });
};

const apiPostTransaction = (newTransaction) => {
  return new Promise(async resolve => {
    setTimeout(async () => {
      const currentTransactions = await apiGetTransactions(); 
      
      const transactionToSave = {
        id: crypto.randomUUID(), 
        ...newTransaction,
        date: newTransaction.date.toISOString(), 
        timestamp: new Date().toISOString(),
      };
      
      const updatedTransactions = [
        ...currentTransactions.map(t => ({...t, date: t.date.toISOString(), timestamp: t.timestamp.toISOString()})), 
        transactionToSave
      ];
      localStorage.setItem(SPREADSHEET_KEY, JSON.stringify(updatedTransactions));
      
      resolve(transactionToSave);
    }, MOCK_LATENCY);
  });
};

const apiDeleteTransaction = (id) => {
  return new Promise(async resolve => {
    setTimeout(async () => {
      const currentTransactions = await apiGetTransactions();
      
      const updatedTransactions = currentTransactions
        .filter(t => t.id !== id)
        .map(t => ({...t, date: t.date.toISOString(), timestamp: t.timestamp.toISOString()})); 

      localStorage.setItem(SPREADSHEET_KEY, JSON.stringify(updatedTransactions));
      resolve();
    }, MOCK_LATENCY);
  });
};

// --- CATEGORY CONFIGURATION (WITH SUB-CATEGORIES) ---

const incomeCategories = [
  { id: 'marc_payout', name: "Mar's Payout", icon: Briefcase, color: 'text-green-500', subcategories: [] },
  { id: 'talon_payout', name: "Talon's Payout", icon: Banknote, color: 'text-green-500', subcategories: [] },
  { id: 'other_income', name: 'Other Income', icon: DollarSign, color: 'text-green-500', subcategories: [] },
];

const expenseCategories = [
  { 
    id: 'personal', 
    name: 'Personal', 
    icon: User, 
    color: 'text-pink-600',
    subcategories: [
      { id: 'gym', name: 'Gym', icon: Dumbbell },
      { id: 'vitamins', name: 'Vitamins', icon: Pill },
      // Icon updated to Syringe for PRP
      { id: 'prp', name: 'PRP', icon: Syringe }, 
    ]
  },
  { 
    id: 'utilities', 
    name: 'Utilities', 
    icon: FileText, // Parent Category Icon
    color: 'text-cyan-600',
    subcategories: [
      // FESCO (Electricity)
      { id: 'fesco', name: 'FESCO', icon: Zap }, 
      // WASA (Water)
      { id: 'wasa', name: 'WASA', icon: Droplet }, 
      // SNGPL (Natural Gas)
      { id: 'sngpl', name: 'SNGPL', icon: Flame }, 
      // Stromfiber
      { id: 'stromfiber', name: 'Stromfiber', icon: Wifi }, 
    ]
  },
  // HOME EXPENSES
  { id: 'home', name: 'Home Expense', icon: Home, color: 'text-orange-600', subcategories: [] }, 
  { id: 'food', name: 'Food/Groceries', icon: Utensils, color: 'text-amber-600', subcategories: [] },
  { id: 'transport', name: 'Transport', icon: CreditCard, color: 'text-indigo-600', subcategories: [] },
];

const allCategories = [...incomeCategories, ...expenseCategories];

// --- CRITICAL FIX: STATIC DEFAULTS FOR STATE INITIALIZATION ---
const STATIC_DEFAULT_EXPENSE_ID = expenseCategories[0]?.id || 'default_expense';
const STATIC_DEFAULT_INCOME_ID = incomeCategories[0]?.id || 'default_income';

// Helper for formatting currency (PKR)
const formatCurrency = (value) => {
    return new Intl.NumberFormat('en-PK', {
      style: 'currency',
      currency: 'PKR',
      minimumFractionDigits: 0,
    }).format(value);
};

// --- CSV Helper Functions (Updated for subcategory) ---
const convertToCSV = (data) => {
    if (data.length === 0) return "";
    const headers = ["type", "amount", "date", "category", "subcategory", "description"]; 
    const headerRow = headers.join(',');
    const rows = data.map(item => {
        const escapeValue = (val) => {
            if (val === null || val === undefined) return '';
            let s = String(val);
            if (s.includes(',') || s.includes('"')) {
                s = s.replace(/"/g, '""'); 
                return `"${s}"`;
            }
            return s;
        };
        const dateString = item.date instanceof Date ? item.date.toISOString().slice(0, 10) : item.date;
        return headers.map(header => {
            if (header === 'date') return escapeValue(dateString);
            return escapeValue(item[header]);
        }).join(',');
    });
    return [headerRow, ...rows].join('\n');
};

const parseCSV = (csv) => {
    const lines = csv.trim().split('\n').filter(line => line.trim() !== '');
    if (lines.length < 2) throw new Error("CSV must contain a header row and at least one data row.");
    const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
    const requiredHeaders = ["type", "amount", "date", "category", "description"];
    
    let hasSubcategory = headers.includes("subcategory");

    if (!requiredHeaders.every(h => headers.includes(h))) {
        throw new Error(`CSV must contain all required columns in the first row: ${requiredHeaders.join(', ')}`);
    }

    const result = [];
    for (let i = 1; i < lines.length; i++) {
        const values = lines[i].split(',');
        if (values.length < headers.length) continue; 
        const obj = {};
        headers.forEach((header, index) => {
            let value = values[index];
            if (value && value.startsWith('"') && value.endsWith('"')) {
                value = value.substring(1, value.length - 1).replace(/""/g, '"');
            }
            obj[header] = value ? value.trim() : '';
        });

        const amount = parseFloat(obj.amount);
        const type = obj.type ? obj.type.toLowerCase() : '';
        const transactionDate = new Date(obj.date);

        if (isNaN(amount) || amount <= 0 || !['income', 'expense'].includes(type) || isNaN(transactionDate.getTime())) continue;

        result.push({
            type: type,
            amount: amount,
            date: transactionDate, 
            category: obj.category, 
            subcategory: hasSubcategory ? (obj.subcategory || null) : null, 
            description: obj.description || (type === 'income' ? 'Bulk Income' : 'Bulk Expense')
        });
    }
    if (result.length === 0) throw new Error("No valid transactions were found or imported.");
    return result;
};

// --- MAIN APP COMPONENT ---
const App = () => {
  // --- STATE DEFINITIONS ---
  const [allTransactions, setAllTransactions] = useState([]); 
  const [loading, setLoading] = useState(true); 
  const [selectedMonthYear, setSelectedMonthYear] = useState(''); 
  const [transactionToDelete, setTransactionToDelete] = useState(null); 
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalPurpose, setModalPurpose] = useState('export'); 
  const [modalData, setModalData] = useState('');
  const [isProcessingBulk, setIsProcessingBulk] = useState(false);
  const [bulkStatus, setBulkStatus] = useState('');
  
  // Form State
  const [type, setType] = useState('expense'); 
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10)); 
  const [description, setDescription] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  
  const [category, setCategory] = useState(STATIC_DEFAULT_EXPENSE_ID); 
  const [subcategory, setSubcategory] = useState(null); 

  const isInitialLoad = useRef(true);


  // --- DATA FETCHING (Polling) ---
  const fetchData = async () => {
    if (isInitialLoad.current) setLoading(true); 

    try {
        const fetchedTransactions = await apiGetTransactions();
        const sortedTransactions = fetchedTransactions.sort((a, b) => b.date.getTime() - a.date.getTime()); 
        setAllTransactions(sortedTransactions);

        if (isInitialLoad.current) {
             if (sortedTransactions.length > 0) {
                const newestMonthYear = sortedTransactions[0].date.toISOString().slice(0, 7);
                setSelectedMonthYear(newestMonthYear);
            } else {
                setSelectedMonthYear('');
            }
        }
    } catch (error) {
        console.error("Error fetching data:", error);
    } finally {
        if (isInitialLoad.current) {
            setLoading(false);
            isInitialLoad.current = false;
        }
    }
  };

  useEffect(() => {
    fetchData(); 
    const intervalId = setInterval(fetchData, 1500); 
    return () => clearInterval(intervalId); 
  }, []); 


  // --- USEMEMOS AND USECALLBACKS ---

  const getCategoryDetails = (type, categoryId, subcategoryId) => {
    const list = type === 'income' ? incomeCategories : expenseCategories;
    const detail = list.find(c => c.id === categoryId);
    
    let subDetail = null;
    if (detail && subcategoryId) {
        subDetail = detail.subcategories.find(sc => sc.id === subcategoryId);
    }

    if (!detail) {
        return { 
            name: type === 'income' ? 'Unknown Income' : 'Unknown Expense', 
            icon: type === 'income' ? DollarSign : PackageOpen, 
            color: type === 'income' ? 'text-green-500' : 'text-gray-500',
            subName: null,
            subIcon: null
        };
    }
    
    return { 
        ...detail, 
        subName: subDetail ? subDetail.name : null, 
        subIcon: subDetail ? subDetail.icon : null 
    };
  };
  
  const currentCategories = useMemo(() => {
    return type === 'income' ? incomeCategories : expenseCategories;
  }, [type]);

  const selectedMainCategory = useMemo(() => {
    return currentCategories.find(c => c.id === category);
  }, [category, currentCategories]);

  const transactionDetailsToDelete = useMemo(() => 
    allTransactions.find(t => t.id === transactionToDelete)
  , [transactionToDelete, allTransactions]);

  const availableMonths = useMemo(() => {
    const monthSet = new Set();
    allTransactions.forEach(t => t.date && t.date.toISOString().slice(0, 7) && monthSet.add(t.date.toISOString().slice(0, 7)));
    return Array.from(monthSet).sort().reverse(); 
  }, [allTransactions]);
  
  const filteredTransactions = useMemo(() => {
    if (!selectedMonthYear) {
        return allTransactions.sort((a, b) => b.date.getTime() - a.date.getTime());
    }
    return allTransactions
      .filter(t => t.date && t.date.toISOString().startsWith(selectedMonthYear))
      .sort((a, b) => b.date.getTime() - a.date.getTime()); 
  }, [allTransactions, selectedMonthYear]);
  
  const { totalIncome, totalExpense, netBalance } = filteredTransactions.reduce((acc, t) => {
    if (t.type === 'income') {
      acc.totalIncome += t.amount;
    } else {
      acc.totalExpense += t.amount;
    }
    acc.netBalance = acc.totalIncome - acc.totalExpense;
    return acc;
  }, { totalIncome: 0, totalExpense: 0, netBalance: 0 });
  
  const monthTitle = useMemo(() => {
    if (loading) return 'Loading...';
    if (allTransactions.length === 0) return 'No Data';
    if (!selectedMonthYear) return 'All Time';
    return new Date(selectedMonthYear + '-01').toLocaleDateString('en-US', { year: 'numeric', month: 'long' });
  }, [loading, selectedMonthYear, allTransactions.length]);

  // --- FORM LOGIC & EFFECTS ---
  
  // Effect: When transaction type changes, reset the category selection
  useEffect(() => {
    const newCategory = type === 'expense' ? STATIC_DEFAULT_EXPENSE_ID : STATIC_DEFAULT_INCOME_ID;
    setCategory(newCategory);
    setSubcategory(null);
  }, [type]);

  // Effect: When main category changes, reset subcategory and set default if available
  useEffect(() => {
    const mainCat = allCategories.find(c => c.id === category);
    if (mainCat && mainCat.subcategories && mainCat.subcategories.length > 0) {
        if (!subcategory || !mainCat.subcategories.find(sc => sc.id === subcategory)) {
             setSubcategory(mainCat.subcategories[0].id);
        }
    } else {
        setSubcategory(null);
    }
  }, [category, subcategory]);

  const handleAddTransaction = async (e) => {
    e.preventDefault();
    const parsedAmount = parseFloat(amount);
    
    if (isSaving || !amount || parsedAmount <= 0) return;

    if (selectedMainCategory && selectedMainCategory.subcategories.length > 0 && !subcategory) {
        // In a real app, this would show a temporary toast message.
        console.error("Please select a subcategory for this transaction."); 
        return;
    }

    setIsSaving(true);

    try {
      const transactionDate = new Date(date);
      const transactionMonthYear = transactionDate.toISOString().slice(0, 7);

      const transactionData = {
        type,
        amount: parsedAmount,
        description: description || (type === 'income' ? 'New Income' : 'New Expense'),
        category, 
        subcategory: subcategory, 
        date: transactionDate,
      };

      await apiPostTransaction(transactionData);
      
      // Clear form
      setAmount('');
      setDescription('');
      setDate(new Date().toISOString().slice(0, 10));
      
      setSelectedMonthYear(transactionMonthYear);

    } catch (error) {
      console.error('Error posting document: ', error);
    } finally {
      setIsSaving(false);
    }
  };
  
  const handleDeleteTransaction = async (id) => {
    try {
      await apiDeleteTransaction(id);
    } catch (error) {
      console.error('Error deleting document: ', error);
    } finally {
        setTransactionToDelete(null); 
    }
  };
  
  // --- Bulk/Modal functions ---

  const openExportModal = () => {
    setBulkStatus('');
    const exportableData = allTransactions.map(({ id, timestamp, ...rest }) => ({
        ...rest,
        date: rest.date instanceof Date ? rest.date.toISOString().slice(0, 10) : rest.date,
        subcategory: rest.subcategory || '', 
    }));
    setModalData(convertToCSV(exportableData));
    setModalPurpose('export');
    setIsModalOpen(true);
  };

  const openImportModal = () => {
    setBulkStatus('');
    setModalData(''); 
    setModalPurpose('import');
    setIsModalOpen(true);
  };
  

  // --- CONDITIONAL RENDERING ---
  
  return (
    // iOS Style Ultimate Glassmorphism Theme 
    <div 
        className="min-h-screen font-sans p-4 md:p-8 text-gray-900 transition-all duration-500" 
        style={{
            // Intense, multi-colored background for deeper glass effect
            backgroundColor: '#e0f2fe', 
            backgroundImage: 'radial-gradient(circle at 10% 90%, #a78bfa 0%, transparent 40%), radial-gradient(circle at 90% 10%, #34d399 0%, transparent 40%), radial-gradient(circle at 50% 50%, #fcd34d 0%, transparent 50%)', 
            backgroundBlendMode: 'soft-light',
        }}
    >
      <div className="max-w-4xl mx-auto">
        <header className="text-center mb-10">
            <div className='flex justify-between items-center'>
                <div className='w-1/3'></div>
                <div className='w-1/3'>
                    <h1 className="text-4xl font-extrabold tracking-tighter text-gray-900">Ledger</h1>
                    <p className="text-sm text-gray-500 mt-1">Personal Finances (PKR)</p>
                </div>
                {/* Stylish Bulk Actions Button (iOS Capsule Style) */}
                <div className='w-1/3 flex justify-end'>
                    <button
                        onClick={openExportModal}
                        // Enhanced ring and shadow for better glass effect
                        className="flex items-center px-4 py-2 rounded-full bg-white/70 backdrop-blur-lg ring-1 ring-white/80 shadow-lg text-gray-700 font-medium hover:bg-white transition duration-300 transform hover:scale-[1.05] active:scale-100"
                        disabled={loading}
                    >
                        <FileText className='w-4 h-4 mr-2 text-indigo-500' />
                        Data Tools
                    </button>
                </div>
            </div>
        </header>
        
        {/* --- MONTH/YEAR FILTER SELECTOR (iOS Dropdown Style) --- */}
        <div className="flex justify-center mb-8 animate-in fade-in zoom-in duration-300">
            <div className="relative inline-block text-left">
                <select
                    value={selectedMonthYear}
                    onChange={(e) => setSelectedMonthYear(e.target.value)}
                    // Enhanced ring and background for better glass effect
                    className="appearance-none bg-white/90 backdrop-blur-xl ring-1 ring-white/80 text-gray-800 font-medium py-2 pl-4 pr-10 rounded-xl shadow-inner focus:outline-none focus:ring-2 focus:ring-indigo-500 transition duration-300 text-base hover:ring-indigo-200 cursor-pointer"
                    disabled={loading || availableMonths.length === 0}
                >
                    {availableMonths.length > 0 || selectedMonthYear === '' ? (
                        <>
                            <option value="">All Time</option> 
                            {availableMonths.map(month => (
                                <option key={month} value={month}>
                                    {new Date(month + '-01').toLocaleDateString('en-US', { year: 'numeric', month: 'long' })}
                                </option>
                            ))}
                        </>
                    ) : (
                        <option value="">
                            {loading ? 'Loading...' : 'No Data'}
                        </option>
                    )}
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-indigo-500">
                    <Calendar className="w-4 h-4" />
                </div>
            </div>
        </div>

        {/* --- SUMMARY CARDS (Vibrant iOS Widget Style) --- */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8 animate-in fade-in slide-in-from-top-4 duration-500 delay-100">
          <SummaryCard title={`Income`} period={monthTitle} value={totalIncome} icon={TrendingUp} color="bg-gradient-to-br from-green-400 to-green-600" textColor="text-white" />
          <SummaryCard title={`Expenses`} period={monthTitle} value={totalExpense} icon={TrendingDown} color="bg-gradient-to-br from-red-400 to-red-600" textColor="text-white" />
          <SummaryCard title={`Net Balance`} period={monthTitle} value={netBalance} icon={DollarSign} color={netBalance >= 0 ? "bg-gradient-to-br from-indigo-400 to-indigo-600" : "bg-gradient-to-br from-red-400 to-red-600"} textColor="text-white" />
        </div>

        {/* --- NEW TRANSACTION FORM (Bright Glass Card) --- */}
        <div 
          // Enhanced background and ring for better glass effect
          className="bg-white/90 p-6 md:p-8 rounded-3xl shadow-2xl backdrop-blur-xl mb-8 ring-1 ring-white/80 animate-in fade-in slide-in-from-top-4 duration-500 delay-200">
          <h2 className="text-2xl font-semibold mb-6 text-gray-900 border-b border-gray-200 pb-3">Record New Transaction</h2>
          <form onSubmit={handleAddTransaction} className="space-y-6">
            
            {/* Type Selector (iOS segmented control style) */}
            <div className="p-1 bg-gray-200 rounded-xl flex space-x-1 transition duration-300">
              <TypeButton
                label="Income"
                selected={type === 'income'}
                onClick={() => setType('income')}
                icon={PlusCircle}
                color="bg-green-500 shadow-green-400/50"
              />
              <TypeButton
                label="Expense"
                selected={type === 'expense'}
                onClick={() => setType('expense')}
                icon={MinusCircle}
                color="bg-red-500 shadow-red-400/50"
              />
            </div>

            {/* Category Selector (Main Categories) */}
            <div className="space-y-4">
                <label className="block text-sm font-medium text-gray-700">Main Category</label>
                <div className="flex flex-wrap gap-3 transition-all duration-300">
                    {currentCategories.map(cat => (
                        <CategoryButton
                            key={cat.id}
                            category={cat}
                            selected={category === cat.id}
                            onClick={() => setCategory(cat.id)}
                            selectedColor={type === 'income' ? 'bg-green-500 text-white shadow-green-400/50' : 'bg-indigo-500 text-white shadow-indigo-400/50'}
                            defaultColor='bg-white ring-1 ring-gray-300 text-gray-700 hover:bg-gray-100'
                        />
                    ))}
                </div>
            </div>
            
            {/* Subcategory Selector (Conditional) */}
            {selectedMainCategory && selectedMainCategory.subcategories && selectedMainCategory.subcategories.length > 0 && (
                <div className="space-y-4 pt-2">
                    <label className="block text-sm font-medium text-gray-700">Subcategory</label>
                    <div className="flex flex-wrap gap-3 transition-all duration-300">
                        {selectedMainCategory.subcategories.map(subCat => (
                            <CategoryButton
                                key={subCat.id}
                                category={{id: subCat.id, name: subCat.name, icon: subCat.icon}} // Use temporary object structure
                                selected={subcategory === subCat.id}
                                onClick={() => setSubcategory(subCat.id)}
                                selectedColor='bg-purple-500 text-white shadow-purple-400/50'
                                defaultColor='bg-white ring-1 ring-gray-300 text-gray-700 hover:bg-gray-100'
                            />
                        ))}
                    </div>
                </div>
            )}


            {/* Date, Amount and Description Inputs */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-4">
              
              {/* Date Input */}
              <div className="md:col-span-1">
                <label htmlFor="date" className="block text-sm font-medium text-gray-700">Date</label>
                <input
                  id="date"
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  // Enhanced background for better glass effect
                  className="mt-1 block w-full rounded-xl border-gray-300 shadow-inner bg-white/70 backdrop-blur-lg focus:border-indigo-500 focus:ring-indigo-500 p-2 border text-gray-900 text-base transition duration-200 focus:ring-opacity-50"
                />
              </div>

              {/* Amount Input */}
              <div className="md:col-span-1">
                <label htmlFor="amount" className="block text-sm font-medium text-gray-700">
                  Amount (PKR)
                </label>
                <input
                  id="amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="5000"
                  // Enhanced background for better glass effect
                  className="mt-1 block w-full rounded-xl border-gray-300 shadow-inner bg-white/70 backdrop-blur-lg focus:border-indigo-500 focus:ring-indigo-500 p-2 border text-gray-900 text-base transition duration-200 focus:ring-opacity-50"
                />
              </div>

              {/* Description Input */}
              <div className="md:col-span-2">
                <label htmlFor="description" className="block text-sm font-medium text-gray-700">
                  Memo (Optional)
                </label>
                <input
                  id="description"
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g., Dinner with client"
                  // Enhanced background for better glass effect
                  className="mt-1 block w-full rounded-xl border-gray-300 shadow-inner bg-white/70 backdrop-blur-lg focus:border-indigo-500 focus:ring-indigo-500 p-2 border text-gray-900 text-base transition duration-200 focus:ring-opacity-50"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSaving} 
              className={`w-full py-3 px-4 rounded-xl shadow-lg text-white font-semibold tracking-wide transition duration-150 text-base flex items-center justify-center transform ${
                isSaving
                  ? 'bg-gray-400 cursor-not-allowed'
                  : 'bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 shadow-indigo-400/50 hover:shadow-indigo-400/70 hover:scale-[1.005] active:scale-[1.00]' 
              }`}
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-5 h-5 mr-2 animate-spin" /> Submitting...
                </>
              ) : (
                `Submit ${type === 'income' ? 'Income' : 'Expense'} Transaction`
              )}
            </button>
          </form>
        </div>

        {/* --- TRANSACTION HISTORY (Bright Glass Card) --- */}
        <div 
          // Enhanced background and ring for better glass effect
          className="bg-white/90 p-6 md:p-8 rounded-3xl shadow-2xl backdrop-blur-xl ring-1 ring-white/80 animate-in fade-in slide-in-from-top-4 duration-500 delay-300">
          <h2 className="text-2xl font-semibold mb-6 text-gray-900 border-b border-gray-200 pb-3">
            Transaction History 
          </h2>
          {loading && (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-5 h-5 animate-spin text-gray-500" />
              <p className="ml-3 text-gray-600 text-sm">Fetching records...</p>
            </div>
          )}
          {!loading && filteredTransactions.length === 0 && (
            <p className="text-center text-gray-500 italic py-8 text-sm">
                {selectedMonthYear ? `No records found for ${monthTitle}.` : 'Start tracking your expenses!'}
            </p>
          )}

          {/* iOS List Grouping */}
          <div className="space-y-3">
            {!loading && filteredTransactions.map((t, index) => {
              const details = getCategoryDetails(t.type, t.category, t.subcategory);
              const SubIcon = details.subIcon || details.icon;
              return (
                <div 
                    key={t.id} 
                    // Staggered fade-in on component mount/initial data load
                    className="flex items-center justify-between p-4 bg-white rounded-2xl shadow-md ring-1 ring-gray-100 transition-all duration-300 ease-in-out hover:ring-indigo-300 transform hover:scale-[1.005] group animate-in fade-in slide-in-from-bottom-2"
                    style={{ animationDelay: `${50 * index}ms` }}
                >
                  <div className="flex items-center space-x-4">
                    <div className={`p-3 rounded-xl ${t.type === 'income' ? 'bg-green-100' : 'bg-red-100'} shadow-inner`}>
                      <SubIcon className={`w-5 h-5 ${t.type === 'income' ? 'text-green-600' : 'text-red-600'}`} />
                    </div>
                    <div>
                      <p className="font-medium text-gray-800 text-base">{t.description}</p>
                      <p className="text-xs text-gray-500 flex items-center mt-0.5">
                        {details.name} {details.subName && `> ${details.subName}`} <span className="mx-2">•</span> {t.date.toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  <div className='flex items-center space-x-4'>
                    <div className={`font-semibold text-base ${t.type === 'income' ? 'text-green-600' : 'text-red-600'}`}>
                        {t.type === 'income' ? '+' : '-'}{formatCurrency(t.amount)}
                    </div>
                    {/* Stylish Delete Button (Visible on Hover/Mobile) */}
                    <button
                        onClick={() => setTransactionToDelete(t.id)}
                        className="p-1.5 rounded-full text-gray-400 bg-white/50 hover:bg-red-500 hover:text-white transition duration-200 opacity-100 md:opacity-0 md:group-hover:opacity-100 ring-1 ring-gray-200 shadow-sm transform hover:scale-110 active:scale-95"
                        aria-label="Delete transaction"
                    >
                        <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      
      {/* --- Modals (Re-used with adjusted iOS light styles) --- */}
      {isModalOpen && (
        <DataModal 
            purpose={modalPurpose}
            onClose={() => setIsModalOpen(false)}
            data={modalData}
            setData={setModalData}
            openImportModal={openImportModal}
            openExportModal={openExportModal}
            isProcessing={isProcessingBulk}
            status={bulkStatus}
            setIsProcessingBulk={setIsProcessingBulk}
            setBulkStatus={setBulkStatus}
        />
      )}
      {transactionToDelete && transactionDetailsToDelete && (
        <ConfirmationModal
            transaction={transactionDetailsToDelete}
            onCancel={() => setTransactionToDelete(null)}
            onConfirm={() => handleDeleteTransaction(transactionToDelete)}
        />
      )}
    </div>
  );
};

// --- Helper Components ---

const DataModal = ({ purpose, onClose, data, setData, openImportModal, openExportModal, isProcessing, status, setIsProcessingBulk, setBulkStatus }) => {
    
    // Function needs to be defined here to access the set/isProcessing functions passed down
    const handleBulkImport = () => {
        setIsProcessingBulk(true);
        setBulkStatus('');
        try {
            const newTransactions = parseCSV(data);
            
            const localAllCategories = [...incomeCategories, ...expenseCategories];

            const invalidEntry = newTransactions.find(t => {
                const mainCat = localAllCategories.find(c => c.id === t.category);
                if (!mainCat) return true; 
                if (mainCat && mainCat.subcategories.length > 0 && 
                    (!t.subcategory || !mainCat.subcategories.find(sc => sc.id === t.subcategory))) {
                    return true; 
                }
                return false;
            });
            
            if (invalidEntry) {
                throw new Error(`Invalid category/subcategory detected for entry with description: "${invalidEntry.description}". Please check case and IDs.`);
            }

            const savePromises = newTransactions.map(t => apiPostTransaction(t));
            
            Promise.all(savePromises)
                .then(() => {
                    setBulkStatus(`Successfully imported ${newTransactions.length} transactions.`);
                    setData('');
                })
                .catch(error => {
                    setBulkStatus(`Error during save: ${error.message}`);
                    console.error("Bulk save error:", error);
                })
                .finally(() => {
                    setIsProcessingBulk(false);
                });

        } catch (error) {
            setBulkStatus(`Error parsing CSV: ${error.message}`);
            setIsProcessingBulk(false);
        }
    };
    
    return (
        // Modal Backdrop
        <div className="fixed inset-0 bg-gray-900 bg-opacity-40 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-300">
            {/* Modal Card (Glass effect) */}
            <div className="bg-white/95 w-full max-w-3xl rounded-3xl shadow-2xl ring-1 ring-white/80 p-6 backdrop-blur-xl transition duration-300 transform scale-100 animate-in zoom-in duration-300">
                <div className="flex justify-between items-center border-b border-gray-200 pb-3 mb-5">
                    <h3 className="text-xl font-semibold text-gray-900 flex items-center">
                        <FileText className='w-5 h-5 mr-3 text-indigo-500'/>
                        Data Management
                    </h3>
                    <button onClick={onClose} className="p-2 rounded-full text-gray-500 bg-gray-100 hover:bg-gray-200 transition transform hover:scale-105 active:scale-95">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Segmented Control for Tabs */}
                <div className="flex space-x-4 mb-5 p-1 bg-gray-200 rounded-xl">
                    <button 
                        onClick={openExportModal} 
                        className={`flex-1 p-2 rounded-lg font-medium text-sm transition duration-200 transform hover:scale-[1.01] ${purpose === 'export' ? 'bg-white shadow-md text-indigo-600' : 'text-gray-600 hover:bg-gray-100'}`}
                        disabled={isProcessing}
                    >
                        <Download className='w-4 h-4 inline mr-2'/> Export Data
                    </button>
                    <button 
                        onClick={openImportModal} 
                        className={`flex-1 p-2 rounded-lg font-medium text-sm transition duration-200 transform hover:scale-[1.01] ${purpose === 'import' ? 'bg-white shadow-md text-indigo-600' : 'text-gray-600 hover:bg-gray-100'}`}
                        disabled={isProcessing}
                    >
                        <Upload className='w-4 h-4 inline mr-2'/> Import Data
                    </button>
                </div>

                {purpose === 'export' && (
                    <>
                        <p className='text-sm text-gray-600 mb-3'>Your complete transaction history in CSV format. Includes the **subcategory** column.</p>
                        <textarea
                            value={data}
                            readOnly
                            rows="10"
                            className="w-full p-3 rounded-xl border border-gray-300 font-mono text-xs bg-gray-50 text-gray-800 resize-none focus:ring-indigo-500 focus:border-indigo-500 shadow-inner"
                        />
                    </>
                )}

                {purpose === 'import' && (
                    <>
                        <p className='text-sm text-gray-600 mb-3'>Paste your CSV data here. Consider including the **subcategory** column if you use nested categories.</p>
                        <textarea
                            value={data}
                            onChange={(e) => setData(e.target.value)}
                            rows="10"
                            placeholder={`type,amount,date,category,subcategory,description\nexpense,5000,2024-10-21,utilities,fesco,"October electricity bill"`}
                            className="w-full p-3 rounded-xl border border-gray-300 font-mono text-xs bg-gray-50 text-gray-800 resize-none focus:ring-indigo-500 focus:border-indigo-500 shadow-inner"
                        />
                        <button
                            onClick={handleBulkImport}
                            disabled={isProcessing || !data}
                            className={`w-full py-3 mt-4 rounded-xl text-white font-semibold transition duration-200 text-base flex items-center justify-center transform hover:scale-[1.005] active:scale-[1.00] ${
                                isProcessing ? 'bg-gray-400' : 'bg-green-600 hover:bg-green-500 shadow-lg shadow-green-400/50'
                            }`}
                        >
                            {isProcessing ? <><Loader2 className="w-5 h-5 mr-2 animate-spin" /> Processing...</> : <><Save className="w-5 h-5 mr-2" /> Save Bulk Entries</>}
                        </button>
                    </>
                )}
                {status && (
                    <p className={`mt-4 p-3 rounded-xl font-medium text-sm transition duration-300 ${status.includes('Error') ? 'bg-red-500 text-white' : 'bg-green-500 text-white'}`}>
                        {status}
                    </p>
                )}
            </div>
        </div>
    );
};

const ConfirmationModal = ({ transaction, onCancel, onConfirm }) => {
    // This helper must be defined locally as it relies on the global category lists
    const getCategoryDetails = (type, categoryId, subcategoryId) => {
        const list = type === 'income' ? incomeCategories : expenseCategories;
        const detail = list.find(c => c.id === categoryId);
        let subDetail = null;
        if (detail && subcategoryId) {
            subDetail = detail.subcategories.find(sc => sc.id === subcategoryId);
        }
        return { 
            name: detail ? detail.name : 'Unknown',
            subName: subDetail ? subDetail.name : null 
        };
    };
    const details = getCategoryDetails(transaction.type, transaction.category, transaction.subcategory);
    const categoryName = details.subName ? `${details.name} > ${details.subName}` : details.name;

    return (
        // Modal Backdrop
        <div className="fixed inset-0 bg-gray-900 bg-opacity-40 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-300">
            {/* Modal Card (Glass effect) */}
            <div className="bg-white/95 w-full max-w-sm rounded-3xl shadow-2xl ring-1 ring-white/80 p-6 backdrop-blur-xl transition duration-300 transform scale-100 animate-in zoom-in duration-300">
                <div className="text-center">
                    <Trash2 className="w-7 h-7 mx-auto text-red-500 mb-4 animate-bounce-once" />
                    <h3 className="text-lg font-bold text-gray-900 mb-3">Confirm Deletion</h3>
                    <p className="text-gray-600 mb-5 text-sm">
                        Are you sure you want to permanently remove this entry?
                    </p>
                    <div className={`p-3 rounded-xl mb-6 font-semibold text-sm transition-colors ${transaction.type === 'income' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                        {transaction.description} ({categoryName}) | {formatCurrency(transaction.amount)}
                    </div>
                </div>
                <div className="flex space-x-4">
                    <button
                        onClick={onCancel}
                        className="flex-1 py-3 rounded-xl font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 transition text-base transform hover:scale-[1.03] active:scale-95"
                    >
                        Keep
                    </button>
                    <button
                        onClick={onConfirm}
                        className="flex-1 py-3 rounded-xl font-semibold text-white bg-red-600 hover:bg-red-500 transition shadow-lg text-base shadow-red-400/50 transform hover:scale-[1.03] active:scale-95"
                    >
                        Delete Forever
                    </button>
                </div>
            </div>
        </div>
    );
}

const SummaryCard = ({ title, period, value, icon: Icon, color, textColor }) => {
  const formattedValue = formatCurrency(value);

  return (
    <div className={`p-5 rounded-3xl shadow-xl border border-white/20 ${color} flex flex-col justify-between h-32 transition duration-500 transform hover:scale-[1.03] hover:shadow-2xl`}>
      <div className='flex justify-between items-start'>
        <div className={`p-2 rounded-lg bg-white/20 backdrop-blur-sm shadow-md`}>
            <Icon className={`w-5 h-5 ${textColor}`} />
        </div>
        <p className="text-sm font-medium text-white/90">{title}</p>
      </div>
      <div>
        <p className={`text-3xl font-bold tracking-tight ${textColor}`}>{formattedValue}</p>
        <p className="text-xs font-light text-white/70 mt-1">{period}</p> 
      </div>
    </div>
  );
};

const TypeButton = ({ label, selected, onClick, icon: Icon, color }) => (
    <button
        type="button"
        onClick={onClick}
        className={`flex-1 flex items-center justify-center p-2 rounded-lg font-semibold text-sm transition duration-200 transform ${
            selected
                ? `${color} text-white shadow-md scale-[1.02] active:scale-100`
                : 'bg-transparent text-gray-600 hover:bg-gray-100 hover:scale-[1.01] active:scale-100'
        }`}
    >
        <Icon className="w-4 h-4 mr-2" />
        {label}
    </button>
);


const CategoryButton = ({ category, selected, onClick, selectedColor, defaultColor }) => (
  // Pill Button with animation
  <button
    type="button"
    onClick={onClick}
    className={`flex items-center px-3 py-1.5 rounded-full text-xs font-medium transition duration-200 shadow-sm transform hover:scale-[1.08] active:scale-95 ${
      selected
        ? selectedColor
        : defaultColor
    }`}
  >
    {category.icon && <category.icon className="w-3 h-3 mr-2" />}
    {category.name}
  </button>
);


export default App;