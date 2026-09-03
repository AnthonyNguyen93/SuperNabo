/**
 * Utility hỗ trợ tính toán và hiển thị biểu thức máy tính an toàn
 */

export function isOperator(char: string): boolean {
  return ['+', '-', '×', '÷', '*', '/'].includes(char);
}

export function normalizeOperator(op: string): string {
  if (op === '*') return '×';
  if (op === '/') return '÷';
  return op;
}

/**
 * Định dạng biểu thức toán học có dấu chấm phân cách hàng nghìn
 * VD: "150000+35000*2" -> "150.000 + 35.000 × 2"
 */
export function formatExpressionDisplay(expr: string): string {
  if (!expr) return '0';

  // Tách thành các phần tử (số và toán tử)
  let result = '';
  let currentNum = '';

  for (let i = 0; i < expr.length; i++) {
    const char = expr[i];
    if (isOperator(char)) {
      if (currentNum) {
        result += Number(currentNum).toLocaleString('vi-VN');
        currentNum = '';
      }
      result += ` ${normalizeOperator(char)} `;
    } else if (/\d/.test(char)) {
      currentNum += char;
    }
  }

  if (currentNum) {
    result += Number(currentNum).toLocaleString('vi-VN');
  }

  return result.trim() || '0';
}

/**
 * Tính toán giá trị của biểu thức toán học một cách an toàn (không dùng eval)
 * Ưu tiên nhân chia trước, cộng trừ sau.
 */
export function evaluateExpression(expr: string): number {
  if (!expr || !expr.trim()) return 0;

  // Chuẩn hóa toán tử về chuẩn JS (*, /)
  const clean = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/[^\d+\-*/]/g, '');
  if (!clean) return 0;

  const tokens: (number | string)[] = [];
  let currentNum = '';

  for (let i = 0; i < clean.length; i++) {
    const char = clean[i];
    if (['+', '-', '*', '/'].includes(char)) {
      if (currentNum) {
        tokens.push(parseFloat(currentNum));
        currentNum = '';
      }
      tokens.push(char);
    } else if (/\d/.test(char)) {
      currentNum += char;
    }
  }

  if (currentNum) {
    tokens.push(parseFloat(currentNum));
  }

  // Bỏ các toán tử thừa ở cuối biểu thức (VD: "150000 + ")
  while (tokens.length > 0 && typeof tokens[tokens.length - 1] === 'string') {
    tokens.pop();
  }

  if (tokens.length === 0) return 0;
  if (tokens.length === 1 && typeof tokens[0] === 'number') return tokens[0];

  // Bước 1: Nhân và chia trước
  const pass1: (number | string)[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token === '*' || token === '/') {
      const prev = pass1.pop() as number;
      const next = tokens[++i] as number;
      if (typeof prev !== 'number' || typeof next !== 'number') return 0;
      const res = token === '*' ? prev * next : (next !== 0 ? prev / next : prev);
      pass1.push(res);
    } else {
      pass1.push(token);
    }
  }

  // Bước 2: Cộng và trừ
  if (pass1.length === 0 || typeof pass1[0] !== 'number') return 0;
  let total = pass1[0] as number;

  for (let i = 1; i < pass1.length; i += 2) {
    const op = pass1[i];
    const val = pass1[i + 1] as number;
    if (typeof val === 'number') {
      if (op === '+') total += val;
      if (op === '-') total -= val;
    }
  }

  return isNaN(total) ? 0 : Math.max(0, Math.round(total));
}
