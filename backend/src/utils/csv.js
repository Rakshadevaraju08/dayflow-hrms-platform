const escapeCsvValue = (value) => {
  if (value === null || value === undefined) return '';
  let str = String(value);

  // Neutralize Excel formula prefixes while preserving negative numbers and ISO dates
  if (/^[=+@]/.test(str) || (/^-/.test(str) && !/^-\d+(\.\d+)?$/.test(str))) {
    str = `'${str}`;
  }

  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

/**
 * Serialize tabular columns/rows to UTF-8 BOM CSV for reliable Excel compatibility.
 */
const buildCsv = (headers, rows, { bom = true } = {}) => {
  const headerLine = headers.map(escapeCsvValue).join(',');
  const dataLines = rows.map((row) => row.map(escapeCsvValue).join(','));
  const content = [headerLine, ...dataLines].join('\r\n');
  return bom ? `\uFEFF${content}` : content;
};

module.exports = {
  escapeCsvValue,
  buildCsv,
};
