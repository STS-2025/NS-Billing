import { useState, useEffect } from 'react'
import {
  Calculator as CalcIcon, X, Delete, ArrowRight, RotateCcw,
  IndianRupee, Coins, Check, Copy, Sparkles, Plus, Minus
} from 'lucide-react'
import { useLanguage } from '../../context/LanguageContext'

export function POSCalculator({ isOpen, onClose, currentBillTotal = null, initialTab = null, onApplyCashReceived = null }) {
  const { t, lang } = useLanguage()
  const [activeTab, setActiveTab] = useState(() => {
    if (initialTab) return initialTab
    if (currentBillTotal != null && currentBillTotal > 0) return 'change'
    return 'math'
  })

  // --- Math Calculator State ---
  const [display, setDisplay] = useState('0')
  const [prevVal, setPrevVal] = useState(null)
  const [operation, setOperation] = useState(null)
  const [resetNext, setResetNext] = useState(false)
  const [calcHistory, setCalcHistory] = useState([])

  // --- Change Tender State ---
  const round2 = (num) => Math.round((Number(num) || 0) * 100) / 100
  const [billAmount, setBillAmount] = useState(currentBillTotal ? String(round2(currentBillTotal)) : '0')
  const [cashReceived, setCashReceived] = useState('')

  // Sync if currentBillTotal changes or modal opens
  useEffect(() => {
    if (currentBillTotal != null && currentBillTotal > 0) {
      setBillAmount(String(round2(currentBillTotal)))
      setActiveTab('change')
      setCashReceived('')
    }
  }, [currentBillTotal, isOpen])

  // --- Packet Multiplier State ---
  const [packetRate, setPacketRate] = useState('45')
  const [packetCount, setPacketCount] = useState('12')

  // Math keypad logic
  const handleDigit = (d) => {
    if (display === '0' || resetNext) {
      setDisplay(String(d))
      setResetNext(false)
    } else {
      if (display.length < 14) {
        setDisplay(display + String(d))
      }
    }
  }

  const handleDecimal = () => {
    if (resetNext) {
      setDisplay('0.')
      setResetNext(false)
      return
    }
    if (!display.includes('.')) {
      setDisplay(display + '.')
    }
  }

  const handleOp = (op) => {
    const cur = parseFloat(display)
    if (prevVal === null) {
      setPrevVal(cur)
    } else if (operation) {
      const res = calculateResult(prevVal, cur, operation)
      setPrevVal(res)
      setDisplay(String(res))
    }
    setOperation(op)
    setResetNext(true)
  }

  const calculateResult = (a, b, op) => {
    let res = 0
    switch (op) {
      case '+': res = a + b; break
      case '-': res = a - b; break
      case '×': res = a * b; break
      case '÷': res = b !== 0 ? a / b : 0; break
      default: res = b
    }
    return Math.round(res * 1000) / 1000
  }

  const handleEquals = () => {
    if (prevVal === null || !operation) return
    const cur = parseFloat(display)
    const res = calculateResult(prevVal, cur, operation)
    const equation = `${prevVal} ${operation} ${cur} = ${res}`
    setCalcHistory(prev => [equation, ...prev.slice(0, 4)])
    setDisplay(String(res))
    setPrevVal(null)
    setOperation(null)
    setResetNext(true)
  }

  const handleClear = () => {
    setDisplay('0')
    setPrevVal(null)
    setOperation(null)
    setResetNext(false)
  }

  const handleBackspace = () => {
    if (resetNext) return
    if (display.length > 1) {
      setDisplay(display.slice(0, -1))
    } else {
      setDisplay('0')
    }
  }

  const handlePercent = () => {
    const cur = parseFloat(display)
    setDisplay(String(cur / 100))
  }

  // Keyboard navigation for calculator
  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return
      if (e.key >= '0' && e.key <= '9') {
        handleDigit(e.key)
      } else if (e.key === '.') {
        handleDecimal()
      } else if (e.key === '+') {
        handleOp('+')
      } else if (e.key === '-') {
        handleOp('-')
      } else if (e.key === '*' || e.key === 'x') {
        handleOp('×')
      } else if (e.key === '/') {
        e.preventDefault()
        handleOp('÷')
      } else if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault()
        handleEquals()
      } else if (e.key === 'Backspace') {
        handleBackspace()
      } else if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, display, prevVal, operation, resetNext])

  // Change tender computation - exact decimal support
  const billNum = round2(parseFloat(billAmount) || 0)
  const cashNum = round2(parseFloat(cashReceived) || 0)
  const changeDue = round2(cashNum - billNum)

  // Denominations for change
  const getDenominations = (amount) => {
    if (amount <= 0) return []
    let rem = Math.round(amount)
    const notes = [500, 200, 100, 50, 20, 10, 5, 2, 1]
    const breakdown = []
    for (const note of notes) {
      if (rem >= note) {
        const count = Math.floor(rem / note)
        breakdown.push({ note, count })
        rem %= note
      }
    }
    return breakdown
  }

  // Packet total calculation
  const packetTotal = (parseFloat(packetRate) || 0) * (parseFloat(packetCount) || 0)

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden border-2 border-[#0B3B82] flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="bg-[#0B3B82] px-4 py-3.5 text-white flex items-center justify-between border-b-2 border-[#D31018]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#D31018] flex items-center justify-center text-white shadow-xs">
              <CalcIcon className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black tracking-wide flex items-center gap-1.5">
                {t('calc_modal_title')}
                <span className="text-[10px] bg-amber-400 text-amber-950 px-1.5 py-0.2 rounded font-bold">
                  {lang === 'ta' ? 'கணக்கு' : 'CALC'}
                </span>
              </h3>
              <p className="text-[10px] text-blue-200">{t('calc_modal_sub')}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white text-xs transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="grid grid-cols-3 bg-gray-100 p-1 border-b border-gray-200 text-xs font-bold">
          <button
            onClick={() => setActiveTab('math')}
            className={`py-2 rounded-xl transition-all flex items-center justify-center gap-1 ${
              activeTab === 'math'
                ? 'bg-[#0B3B82] text-white shadow-xs'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <CalcIcon className="w-3.5 h-3.5" />
            {t('calc_tab_standard')}
          </button>
          <button
            onClick={() => setActiveTab('change')}
            className={`py-2 rounded-xl transition-all flex items-center justify-center gap-1 ${
              activeTab === 'change'
                ? 'bg-[#D31018] text-white shadow-xs'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Coins className="w-3.5 h-3.5" />
            {t('calc_tab_change')}
          </button>
          <button
            onClick={() => setActiveTab('packets')}
            className={`py-2 rounded-xl transition-all flex items-center justify-center gap-1 ${
              activeTab === 'packets'
                ? 'bg-[#0B3B82] text-white shadow-xs'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            {t('calc_tab_packets')}
          </button>
        </div>

        {/* TAB 1: STANDARD MATH CALCULATOR */}
        {activeTab === 'math' && (
          <div className="p-4 flex flex-col flex-1">
            {/* Screen */}
            <div className="bg-[#072B63] text-white p-3.5 rounded-2xl mb-3 shadow-inner flex flex-col items-end justify-between min-h-[85px] border border-blue-900">
              <div className="text-[11px] text-blue-300 font-mono tracking-wider h-4 overflow-hidden">
                {prevVal !== null && `${prevVal} ${operation || ''}`}
              </div>
              <div className="text-3xl font-mono font-black tracking-tight text-white truncate max-w-full">
                {display}
              </div>
            </div>

            {/* Recent Tape / Equation preview */}
            {calcHistory.length > 0 && (
              <div className="text-[10px] text-gray-500 font-mono px-1 pb-1.5 truncate">
                {lang === 'ta' ? 'கடைசி' : 'Last'}: {calcHistory[0]}
              </div>
            )}

            {/* Keys Grid */}
            <div className="grid grid-cols-4 gap-2 flex-1">
              <button
                onClick={handleClear}
                className="p-3 bg-red-100 hover:bg-red-200 text-[#D31018] font-black rounded-xl text-sm transition-all"
              >
                C
              </button>
              <button
                onClick={handleBackspace}
                className="p-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-black rounded-xl text-sm transition-all flex items-center justify-center"
              >
                <Delete className="w-4 h-4" />
              </button>
              <button
                onClick={handlePercent}
                className="p-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-black rounded-xl text-sm transition-all"
              >
                %
              </button>
              <button
                onClick={() => handleOp('÷')}
                className="p-3 bg-blue-100 hover:bg-blue-200 text-[#0B3B82] font-black rounded-xl text-base transition-all"
              >
                ÷
              </button>

              {[7, 8, 9].map((n) => (
                <button
                  key={n}
                  onClick={() => handleDigit(n)}
                  className="p-3 bg-gray-50 hover:bg-white text-gray-800 font-bold rounded-xl text-base border border-gray-200 shadow-2xs hover:shadow-xs transition-all active:scale-95"
                >
                  {n}
                </button>
              ))}
              <button
                onClick={() => handleOp('×')}
                className="p-3 bg-blue-100 hover:bg-blue-200 text-[#0B3B82] font-black rounded-xl text-base transition-all"
              >
                ×
              </button>

              {[4, 5, 6].map((n) => (
                <button
                  key={n}
                  onClick={() => handleDigit(n)}
                  className="p-3 bg-gray-50 hover:bg-white text-gray-800 font-bold rounded-xl text-base border border-gray-200 shadow-2xs hover:shadow-xs transition-all active:scale-95"
                >
                  {n}
                </button>
              ))}
              <button
                onClick={() => handleOp('-')}
                className="p-3 bg-blue-100 hover:bg-blue-200 text-[#0B3B82] font-black rounded-xl text-base transition-all"
              >
                -
              </button>

              {[1, 2, 3].map((n) => (
                <button
                  key={n}
                  onClick={() => handleDigit(n)}
                  className="p-3 bg-gray-50 hover:bg-white text-gray-800 font-bold rounded-xl text-base border border-gray-200 shadow-2xs hover:shadow-xs transition-all active:scale-95"
                >
                  {n}
                </button>
              ))}
              <button
                onClick={() => handleOp('+')}
                className="p-3 bg-blue-100 hover:bg-blue-200 text-[#0B3B82] font-black rounded-xl text-base transition-all"
              >
                +
              </button>

              <button
                onClick={() => handleDigit('00')}
                className="p-3 bg-gray-50 hover:bg-white text-gray-800 font-bold rounded-xl text-sm border border-gray-200 shadow-2xs transition-all"
              >
                00
              </button>
              <button
                onClick={() => handleDigit(0)}
                className="p-3 bg-gray-50 hover:bg-white text-gray-800 font-bold rounded-xl text-base border border-gray-200 shadow-2xs transition-all"
              >
                0
              </button>
              <button
                onClick={handleDecimal}
                className="p-3 bg-gray-50 hover:bg-white text-gray-800 font-bold rounded-xl text-base border border-gray-200 shadow-2xs transition-all"
              >
                .
              </button>
              <button
                onClick={handleEquals}
                className="p-3 bg-[#D31018] hover:bg-red-700 text-white font-black rounded-xl text-base shadow-md transition-all active:scale-95"
              >
                =
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: CHANGE / TENDER CALCULATOR */}
        {activeTab === 'change' && (
          <div className="p-4 space-y-3.5 overflow-y-auto">
            <div>
              <label className="text-[11px] font-black text-gray-600 uppercase tracking-wider block mb-1">
                {t('calc_bill_total')}:
              </label>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-gray-400 font-bold">₹</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={billAmount}
                  onChange={(e) => {
                    const val = e.target.value
                    if (val === '' || /^\d*\.?\d*$/.test(val)) setBillAmount(val)
                  }}
                  className="w-full pl-8 pr-3 py-2 bg-gray-50 border-2 border-gray-200 rounded-xl font-bold text-gray-900 text-base focus:border-[#0B3B82] focus:outline-none"
                  placeholder="0.00"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-black text-gray-600 uppercase tracking-wider block mb-1">
                {t('calc_cash_given')}:
              </label>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-gray-400 font-bold">₹</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={cashReceived}
                  onChange={(e) => {
                    const val = e.target.value
                    if (val === '' || /^\d*\.?\d*$/.test(val)) setCashReceived(val)
                  }}
                  className="w-full pl-8 pr-3 py-2 bg-white border-2 border-amber-400 rounded-xl font-black text-gray-900 text-lg focus:border-[#D31018] focus:outline-none shadow-xs"
                  placeholder="0.00"
                  autoFocus
                />
              </div>

              {/* Quick Add Currency Buttons */}
              <div className="grid grid-cols-4 gap-1.5 mt-2">
                {[50, 100, 200, 500].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setCashReceived(String(round2((parseFloat(cashReceived) || 0) + amt)))}
                    className="py-1 px-1.5 bg-blue-50 hover:bg-blue-100 text-[#0B3B82] font-black text-xs rounded-lg border border-blue-200"
                  >
                    +₹{amt}
                  </button>
                ))}
              </div>
              <div className="flex gap-2 mt-1.5">
                <button
                  type="button"
                  onClick={() => setCashReceived(String(billNum))}
                  className="flex-1 py-1 px-2 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 font-bold text-xs rounded-lg border border-emerald-200"
                >
                  {t('calc_exact')}
                </button>
                <button
                  type="button"
                  onClick={() => setCashReceived('')}
                  className="py-1 px-3 bg-gray-100 hover:bg-gray-200 text-gray-600 font-bold text-xs rounded-lg"
                >
                  {t('calc_clear')}
                </button>
              </div>
            </div>

            {/* Change Due Big Display */}
            <div className={`p-4 rounded-2xl border-2 text-center transition-all ${
              changeDue >= 0
                ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
                : 'bg-red-50 border-red-300 text-red-950'
            }`}>
              <p className="text-xs font-black uppercase tracking-wider text-gray-600 mb-0.5">
                {changeDue >= 0 ? t('calc_bal_return') : t('calc_shortage')}
              </p>
              <p className={`text-3xl font-black font-mono ${
                changeDue >= 0 ? 'text-emerald-700' : 'text-[#D31018]'
              }`}>
                ₹{Math.abs(changeDue).toLocaleString('en-IN', { minimumFractionDigits: changeDue % 1 !== 0 ? 2 : 0, maximumFractionDigits: 2 })}
              </p>
              {changeDue > 0 && (
                <div className="mt-2 pt-2 border-t border-emerald-200 text-[11px] text-emerald-800 font-medium">
                  {getDenominations(changeDue).map(d => `${d.count} x ₹${d.note}`).join(' + ')}
                </div>
              )}
            </div>

            {onApplyCashReceived && (
              <button
                onClick={() => {
                  onApplyCashReceived(parseFloat(cashReceived) || 0)
                  onClose()
                }}
                className="w-full py-2.5 bg-[#0B3B82] hover:bg-[#072B63] text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-md"
              >
                <Check className="w-4 h-4" /> {t('calc_apply_btn')}
              </button>
            )}
          </div>
        )}

        {/* TAB 3: PACKETS MULTIPLIER */}
        {activeTab === 'packets' && (
          <div className="p-4 space-y-4 overflow-y-auto">
            <div>
              <label className="text-[11px] font-black text-gray-600 uppercase tracking-wider block mb-1">
                {t('calc_packet_rate')}:
              </label>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-gray-400 font-bold">₹</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={packetRate}
                  onChange={(e) => {
                    const val = e.target.value
                    if (val === '' || /^\d*\.?\d*$/.test(val)) setPacketRate(val)
                  }}
                  className="w-full pl-8 pr-3 py-2 bg-white border-2 border-gray-200 rounded-xl font-bold text-gray-900 focus:border-[#0B3B82] focus:outline-none"
                  placeholder="0.00"
                />
              </div>

              {/* Quick Asafoetida common rates */}
              <div className="flex gap-1.5 mt-2 overflow-x-auto pb-1">
                {[45, 65, 85, 90, 120].map((r) => (
                  <button
                    key={r}
                    onClick={() => setPacketRate(String(r))}
                    className="py-1 px-2 bg-blue-50 hover:bg-blue-100 text-[#0B3B82] font-black text-xs rounded-lg border border-blue-200 shrink-0"
                  >
                    ₹{r}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-[11px] font-black text-gray-600 uppercase tracking-wider block mb-1">
                {t('calc_packet_count')}:
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={packetCount}
                onChange={(e) => {
                  const val = e.target.value
                  if (val === '' || /^\d*$/.test(val)) setPacketCount(val)
                }}
                className="w-full px-3 py-2 bg-white border-2 border-gray-200 rounded-xl font-bold text-gray-900 focus:border-[#0B3B82] focus:outline-none"
                placeholder="0"
              />

              {/* Quick Box / Dozen buttons */}
              <div className="grid grid-cols-4 gap-1.5 mt-2">
                {[6, 12, 24, 48].map((q) => (
                  <button
                    key={q}
                    onClick={() => setPacketCount(String(q))}
                    className="py-1 px-1.5 bg-gray-100 hover:bg-gray-200 text-gray-800 font-black text-xs rounded-lg text-center"
                  >
                    {q} pcs
                  </button>
                ))}
              </div>
            </div>

            {/* Total Display */}
            <div className="bg-[#072B63] text-white p-4 rounded-2xl text-center border-2 border-[#D31018]">
              <p className="text-[11px] font-black uppercase tracking-wider text-blue-200">
                {t('calc_total_amount')}
              </p>
              <p className="text-3xl font-black font-mono mt-1 text-amber-300">
                ₹{packetTotal.toFixed(2)}
              </p>
              <p className="text-[11px] text-blue-200 mt-1">
                {packetCount} pcs × ₹{packetRate}
              </p>
            </div>
          </div>
        )}

        {/* Footer info */}
        <div className="bg-gray-50 px-4 py-2 text-center text-[10px] text-gray-500 border-t border-gray-200 font-medium">
          {t('calc_hotkey_hint')}
        </div>
      </div>
    </div>
  )
}
