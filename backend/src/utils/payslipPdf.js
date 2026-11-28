const PDFDocument = require('pdfkit');

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];
const TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

const twoDigitsToWords = (num) => {
  if (num === 0) return '';
  if (num < 20) return ONES[num];
  const t = Math.floor(num / 10);
  const o = num % 10;
  return o ? `${TENS[t]} ${ONES[o]}` : TENS[t];
};

const threeDigitsToWords = (num) => {
  if (num === 0) return '';
  const hundreds = Math.floor(num / 100);
  const rest = num % 100;
  const parts = [];
  if (hundreds > 0) parts.push(`${ONES[hundreds]} Hundred`);
  if (rest > 0) parts.push(twoDigitsToWords(rest));
  return parts.join(' ');
};

const integerToIndianWords = (n) => {
  if (n === 0) return 'Zero';
  const crores = Math.floor(n / 10000000);
  const lakhs = Math.floor((n % 10000000) / 100000);
  const thousands = Math.floor((n % 100000) / 1000);
  const remainder = n % 1000;

  const parts = [];
  if (crores > 0) parts.push(`${integerToIndianWords(crores)} Crore`);
  if (lakhs > 0) parts.push(`${twoDigitsToWords(lakhs)} Lakh`);
  if (thousands > 0) parts.push(`${twoDigitsToWords(thousands)} Thousand`);
  if (remainder > 0) parts.push(threeDigitsToWords(remainder));
  return parts.join(' ').trim();
};

const numberToWordsINR = (amount) => {
  const safe = Math.max(0, Number(amount || 0));
  const rounded = Math.round(safe * 100);
  const rupees = Math.floor(rounded / 100);
  const paise = rounded % 100;

  const rupeeWords = `${integerToIndianWords(rupees)} Rupee${rupees === 1 ? '' : 's'}`;
  if (paise > 0) {
    return `${rupeeWords} and ${twoDigitsToWords(paise)} Paise Only`;
  }
  return `${rupeeWords} Only`;
};

const formatInrAscii = (amount) =>
  `INR ${new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(amount || 0))}`;

const formatMonthYear = (month, year) =>
  new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

const streamPayslipPdf = (payslip, res) => {
  const emp = payslip.employee || payslip.user || {};
  const empName =
    payslip.employeeName ||
    `${emp.firstName || ''} ${emp.lastName || ''}`.trim() ||
    'Employee';
  const empCode =
    payslip.employeeCode || emp.profile?.employeeId || 'N/A';
  const department =
    payslip.department || emp.profile?.department || 'N/A';
  const designation =
    payslip.designation || emp.profile?.designation || 'N/A';

  const periodLabel = formatMonthYear(payslip.month, payslip.year);
  const fileName = `Dayflow-Payslip-${payslip.year}-${String(
    payslip.month
  ).padStart(2, '0')}-${empCode}.pdf`;

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);

  const doc = new PDFDocument({ size: 'A4', margin: 50 });
  doc.pipe(res);

  // Header
  doc.fillColor('#1e293b').fontSize(22).font('Helvetica-Bold').text('Dayflow', 50, 48);
  doc
    .fillColor('#64748b')
    .fontSize(10)
    .font('Helvetica')
    .text('Dayflow HRMS - Monthly Salary Payslip', 50, 74);

  doc
    .fillColor('#0f172a')
    .fontSize(12)
    .font('Helvetica-Bold')
    .text(`Pay Period: ${periodLabel}`, 320, 50, { width: 225, align: 'right' });
  doc
    .fillColor('#475569')
    .fontSize(10)
    .font('Helvetica')
    .text(`Status: ${payslip.status}`, 320, 68, { width: 225, align: 'right' });
  if (payslip.paidAt) {
    doc.text(
      `Paid On: ${new Date(payslip.paidAt).toISOString().slice(0, 10)}`,
      320,
      82,
      { width: 225, align: 'right' }
    );
  }

  doc
    .moveTo(50, 102)
    .lineTo(545, 102)
    .strokeColor('#cbd5e1')
    .lineWidth(1)
    .stroke();

  // Employee Details
  let y = 118;
  doc.fillColor('#0f172a').fontSize(12).font('Helvetica-Bold').text('Employee Details', 50, y);
  y += 20;

  doc.fontSize(10).font('Helvetica');
  const drawPair = (label1, val1, label2, val2, rowY) => {
    doc.fillColor('#64748b').text(label1, 50, rowY);
    doc.fillColor('#0f172a').font('Helvetica-Bold').text(val1, 145, rowY);
    doc.font('Helvetica').fillColor('#64748b').text(label2, 310, rowY);
    doc.fillColor('#0f172a').font('Helvetica-Bold').text(val2, 405, rowY);
    doc.font('Helvetica');
  };

  drawPair('Employee Name:', empName, 'Employee ID:', empCode, y);
  y += 18;
  drawPair('Department:', department, 'Designation:', designation, y);
  y += 18;
  drawPair('Email:', emp.email || 'N/A', 'Pay Cycle:', periodLabel, y);
  y += 28;

  // Attendance & LOP Breakdown
  doc
    .rect(50, y, 495, 58)
    .fillAndStroke('#f8fafc', '#e2e8f0');

  doc
    .fillColor('#0f172a')
    .fontSize(10)
    .font('Helvetica-Bold')
    .text('Attendance & Loss of Pay (LOP) Summary', 62, y + 10);

  doc.font('Helvetica').fontSize(10).fillColor('#334155');
  doc.text(`Working Days: ${payslip.workingDays}`, 62, y + 32);
  doc.text(`Paid Days: ${payslip.paidDays}`, 220, y + 32);
  doc.text(`LOP Days: ${payslip.lopDays}`, 390, y + 32);
  y += 78;

  // Earnings & Deductions Table
  doc.fillColor('#0f172a').fontSize(12).font('Helvetica-Bold').text('Earnings & Deductions', 50, y);
  y += 18;

  // Table header
  doc.rect(50, y, 242, 24).fillAndStroke('#f1f5f9', '#cbd5e1');
  doc.rect(297, y, 248, 24).fillAndStroke('#f1f5f9', '#cbd5e1');
  doc.fillColor('#0f172a').fontSize(10).font('Helvetica-Bold');
  doc.text('Earnings', 60, y + 7);
  doc.text('Amount', 200, y + 7, { width: 82, align: 'right' });
  doc.text('Deductions', 307, y + 7);
  doc.text('Amount', 453, y + 7, { width: 82, align: 'right' });
  y += 24;

  const drawTableRow = (earnLabel, earnVal, dedLabel, dedVal, rowY) => {
    doc.rect(50, rowY, 242, 24).stroke('#e2e8f0');
    doc.rect(297, rowY, 248, 24).stroke('#e2e8f0');
    doc.font('Helvetica').fontSize(10).fillColor('#334155');
    if (earnLabel) {
      doc.text(earnLabel, 60, rowY + 7);
      doc.text(earnVal, 175, rowY + 7, { width: 107, align: 'right' });
    }
    if (dedLabel) {
      doc.text(dedLabel, 307, rowY + 7);
      doc.text(dedVal, 428, rowY + 7, { width: 107, align: 'right' });
    }
  };

  drawTableRow(
    'Basic Salary',
    formatInrAscii(payslip.basicSalary),
    'Standard Deductions',
    formatInrAscii(payslip.deductions),
    y
  );
  y += 24;
  drawTableRow(
    'Allowances',
    formatInrAscii(payslip.allowances),
    `LOP Deduction (${payslip.lopDays}d)`,
    formatInrAscii(payslip.lopDeduction),
    y
  );
  y += 24;

  const totalDeductions = Number(payslip.deductions || 0) + Number(payslip.lopDeduction || 0);
  doc.rect(50, y, 242, 26).fillAndStroke('#f8fafc', '#cbd5e1');
  doc.rect(297, y, 248, 26).fillAndStroke('#f8fafc', '#cbd5e1');
  doc.font('Helvetica-Bold').fontSize(10).fillColor('#0f172a');
  doc.text('Gross Earnings', 60, y + 8);
  doc.text(formatInrAscii(payslip.grossSalary), 175, y + 8, { width: 107, align: 'right' });
  doc.text('Total Deductions', 307, y + 8);
  doc.text(formatInrAscii(totalDeductions), 428, y + 8, { width: 107, align: 'right' });
  y += 46;

  // Net Pay Box
  doc.rect(50, y, 495, 70).fillAndStroke('#eff6ff', '#bfdbfe');
  doc.fillColor('#1e3a8a').fontSize(11).font('Helvetica-Bold').text('Net Pay Payable', 64, y + 12);
  doc
    .fillColor('#1d4ed8')
    .fontSize(16)
    .font('Helvetica-Bold')
    .text(formatInrAscii(payslip.netSalary), 250, y + 10, { width: 280, align: 'right' });

  doc
    .fillColor('#1e40af')
    .fontSize(10)
    .font('Helvetica')
    .text(`Amount in Words: ${numberToWordsINR(payslip.netSalary)}`, 64, y + 40, {
      width: 465,
    });

  // Footer
  doc
    .fillColor('#94a3b8')
    .fontSize(9)
    .font('Helvetica')
    .text(
      'This is a computer-generated payslip from Dayflow HRMS and does not require a physical signature.',
      50,
      750,
      { width: 495, align: 'center' }
    );

  doc.end();
};

module.exports = {
  numberToWordsINR,
  streamPayslipPdf,
};
