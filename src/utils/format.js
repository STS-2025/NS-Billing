export function formatCurrency(amount, decimals = 2) {
  const num = Number(amount) || 0
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num)
}

export function formatDate(date) {
  if (!date) return '-'
  return new Date(date).toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export function formatDateTime(date) {
  if (!date) return '-'
  return new Date(date).toLocaleString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatTime(date) {
  if (!date) return '-'
  return new Date(date).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function getInitials(name) {
  if (!name) return '?'
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

export function classNames(...classes) {
  return classes.filter(Boolean).join(' ')
}

export function getPaymentMethodLabel(method) {
  const labels = {
    cash: 'Cash',
    upi: 'UPI',
    neft: 'NEFT',
    card: 'NEFT',
    cheque: 'Cheque',
    credit: 'Credit',
    pay_later: 'Credit'
  }
  return labels[method] || (method ? method.toUpperCase() : '')
}

export function getPaymentStatusLabel(status) {
  const labels = { paid: 'Paid', unpaid: 'Unpaid', partial: 'Partial', cancelled: 'Cancelled' }
  return labels[status] || status
}

export function amountInWordsIndian(amount) {
  const num = Math.round(Number(amount) * 100) / 100
  if (isNaN(num) || num === 0) return 'INR Zero Only'

  const a = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'
  ]
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']

  function convertTwoDigits(n) {
    if (n === 0) return ''
    if (n < 20) return a[n]
    return b[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + a[n % 10] : '')
  }

  function convertThreeDigits(n) {
    const hundred = Math.floor(n / 100)
    const rest = n % 100
    let str = ''
    if (hundred > 0) str += a[hundred] + ' Hundred'
    if (rest > 0) str += (str ? ' ' : '') + convertTwoDigits(rest)
    return str
  }

  const intPart = Math.floor(num)
  const decPart = Math.round((num - intPart) * 100)

  let words = ''
  const crore = Math.floor(intPart / 10000000)
  const lakh = Math.floor((intPart % 10000000) / 100000)
  const thousand = Math.floor((intPart % 100000) / 1000)
  const hundreds = intPart % 1000

  if (crore > 0) words += convertThreeDigits(crore) + ' Crore '
  if (lakh > 0) words += convertThreeDigits(lakh) + ' Lakh '
  if (thousand > 0) words += convertThreeDigits(thousand) + ' Thousand '
  if (hundreds > 0) words += convertThreeDigits(hundreds)

  words = words.trim() || 'Zero'

  let decWords = ''
  if (decPart > 0) {
    decWords = ' and ' + convertTwoDigits(decPart) + ' Paise'
  }

  return 'INR ' + words + decWords + ' Only'
}
