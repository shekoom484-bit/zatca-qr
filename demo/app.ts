import qrcode from 'qrcode-generator';
import { ZatcaQrError, decodeQr, encodeQr, type DecodedQr } from '../dist/index.js';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const seller = $<HTMLInputElement>('seller');
const vat = $<HTMLInputElement>('vat');
const timestamp = $<HTMLInputElement>('timestamp');
const total = $<HTMLInputElement>('total');
const vatTotal = $<HTMLInputElement>('vatTotal');
const payloadEl = $('payload');
const counterEl = $('counter');
const statusEl = $('status');
const qrEl = $('qr');
const fieldsEl = $('fields');

const localIso = () => {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 19) + 'Z';
};
timestamp.value = localIso();

const ARABIC_TAGS: Record<string, string> = {
  sellerName: 'اسم البائع',
  vatNumber: 'الرقم الضريبي',
  timestamp: 'وقت الفاتورة',
  total: 'الإجمالي مع الضريبة',
  vatTotal: 'إجمالي الضريبة',
  invoiceHash: 'بصمة الفاتورة',
  signature: 'التوقيع',
  publicKey: 'المفتاح العام',
  stampSignature: 'توقيع الختم',
};

function fieldsTable(decoded: DecodedQr): string {
  const rows = decoded.records
    .map(
      (record) => `<tr>
        <td class="num">${record.tag}</td>
        <td>${ARABIC_TAGS[record.name] ?? 'غير معروف'}</td>
        <td dir="auto">${escapeHtml(record.value)}</td>
        <td class="num">${record.bytes}</td>
      </tr>`
    )
    .join('');
  return `<table>
    <thead><tr><th>#</th><th>الحقل</th><th>القيمة</th><th>بايت</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>`;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);
}

function drawQr(payload: string): void {
  qrEl.innerHTML = '';
  if (!payload) return;
  const qr = qrcode(0, 'M');
  qr.addData(payload);
  qr.make();
  qrEl.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2 });
}

function render(): void {
  const values = {
    sellerName: seller.value,
    vatNumber: vat.value,
    timestamp: timestamp.value,
    total: total.value,
    vatTotal: vatTotal.value,
  };

  try {
    const payload = encodeQr(values);
    const decoded = decodeQr(payload);
    payloadEl.textContent = payload;
    counterEl.textContent = `${decoded.bytes} بايت · ${payload.length} حرف من 700`;
    statusEl.textContent = 'جاهز للمسح';
    statusEl.className = 'status ok';
    fieldsEl.innerHTML = fieldsTable(decoded);
    drawQr(payload);
  } catch (error) {
    const issues = error instanceof ZatcaQrError ? error.issues : [];
    statusEl.textContent = issues.length
      ? `ناقص أو غلط: ${issues.map((issue) => issue.message).join(' · ')}`
      : error instanceof Error
        ? error.message
        : 'خطأ غير معروف';
    statusEl.className = 'status bad';
    payloadEl.textContent = '';
    counterEl.textContent = '';
    fieldsEl.innerHTML = '';
    drawQr('');
  }
}

for (const input of [seller, vat, timestamp, total, vatTotal]) {
  input.addEventListener('input', render);
}

$('copy').addEventListener('click', async () => {
  const text = payloadEl.textContent ?? '';
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    $('copy').textContent = 'تم النسخ';
    setTimeout(() => ($('copy').textContent = 'نسخ'), 1500);
  } catch {
    $('copy').textContent = 'تعذر النسخ';
  }
});

for (const tab of document.querySelectorAll<HTMLButtonElement>('.tab')) {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((item) => item.classList.toggle('active', item === tab));
    $('panel-build').hidden = tab.dataset.tab !== 'build';
    $('panel-read').hidden = tab.dataset.tab !== 'read';
  });
}

$('decode-button').addEventListener('click', () => {
  const input = $<HTMLTextAreaElement>('decode-input').value;
  const output = $('decode-result');
  try {
    const decoded = decodeQr(input);
    const problems = [
      decoded.missing.length ? `حقول ناقصة: ${decoded.missing.map((key) => ARABIC_TAGS[key] ?? key).join('، ')}` : 'الحقول الخمسة موجودة',
      decoded.overLimit ? 'أطول من 700 حرف' : `${decoded.characters} حرف`,
    ];
    output.innerHTML = `<p class="status ${decoded.missing.length ? 'bad' : 'ok'}">${problems.join(' · ')}</p>${fieldsTable(decoded)}`;
  } catch (error) {
    output.innerHTML = `<p class="status bad">${error instanceof Error ? escapeHtml(error.message) : 'تعذر القراءة'}</p>`;
  }
});

render();
