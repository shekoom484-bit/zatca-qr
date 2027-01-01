[![CI](https://github.com/shekoom484-bit/zatca-qr/actions/workflows/ci.yml/badge.svg)](https://github.com/shekoom484-bit/zatca-qr/actions/workflows/ci.yml)

# zatca-qr — رمز QR لفاتورة ZATCA (فاتورة) بالعربي

**English summary:** A small, dependency-free TypeScript library and CLI that builds, decodes and validates the QR payload Saudi Arabia's ZATCA (Fatoora) requires on e-invoices: the five Phase 1 fields encoded as Tag-Length-Value, then Base64. It reproduces ZATCA's own worked example byte for byte, counts lengths in UTF-8 bytes (the bug that breaks Arabic seller names), validates the 15-digit VAT number, the ISO timestamp and the amounts, and ships a browser tool that builds a scannable QR and decodes an existing one. 15 tests.

**أداة مباشرة في المتصفح:** https://shekoom484-bit.github.io/zatca-qr/

![الأداة](docs/screenshots/tool.png)

الهاتف: <img src="docs/screenshots/tool-phone.png" alt="الأداة على الهاتف" width="300">

---

## ليه الأداة دي

كل فاتورة إلكترونية مبسطة في السعودية لازم يكون عليها رمز QR، ومحتوى الرمز مش نص عادي: خمسة حقول مشفّرة بصيغة TLV ثم Base64.

أكتر غلطة بتتكرر في التطبيقات العربية: **طول الحقل بيتحسب بعدد الحروف مش بعدد البايتات**. الحرف العربي في UTF-8 بياخد بايتين، فاسم بائع زي «شركة النور للتجارة» طوله ٣٤ بايت وهو ٢٠ حرف. لو حسبته بالحروف، الطول اللي بيتكتب في البايت التاني غلط، والرمز بيطلع تالف ومحدش بيلاحظ غير لما حد يمسحه.

المكتبة هنا:

- بتحسب الطول بالبايتات (UTF-8) دايمًا.
- بتطابق **مثال ZATCA الرسمي** بايت ببايت، وفيه اختبار بيثبت ده.
- بترفض الاسم الأطول من ٢٥٥ بايت بدل ما تطلع رمز غلط بصمت.
- بتتحقق من الرقم الضريبي (١٥ رقم، يبدأ وينتهي بـ 3)، والوقت (ISO 8601 مع منطقة)، والمبالغ (منزلتين عشريتين).
- بتقرأ رمز موجود وترجّع الحقول بأسمائها، وتقول إيه الناقص.

## التركيب

```bash
npm install @shehab3456/zatca-qr
```

> منشورة على npm: https://www.npmjs.com/package/@shehab3456/zatca-qr

## الاستخدام

```ts
import { encodeQr, decodeQr } from '@shehab3456/zatca-qr';

const payload = encodeQr({
  sellerName: 'شركة النور للتجارة',
  vatNumber: '310122393500003',
  timestamp: '2026-12-29T21:00:00Z',
  total: '115.00',
  vatTotal: '15.00',
});

// AQx... — النص اللي بيتحط جوه رمز الـ QR
```

قراءة رمز من فاتورة:

```ts
const decoded = decodeQr('AQxCb2JzIFJlY29yZHMCDzMxMDEyMjM5MzUwMDAwMwMUMjAyMi0wNC0yNVQxNTozMDowMFoEBzEwMDAuMDAFBjE1MC4wMA==');

decoded.fields;
// { sellerName: 'Bobs Records', vatNumber: '310122393500003',
//   timestamp: '2022-04-25T15:30:00Z', total: '1000.00', vatTotal: '150.00' }

decoded.missing;  // [] — كل الحقول الخمسة موجودة
decoded.bytes;    // 70
decoded.overLimit; // false (ZATCA بيحدد ٧٠٠ حرف أقصى)
```

من الطرفية:

```bash
npx @shehab3456/zatca-qr --seller "شركة النور للتجارة" --vat 310122393500003 \
  --total 115.00 --vat-total 15.00 --qr

npx @shehab3456/zatca-qr --decode "AQxCb2JzIFJlY29yZHMCDzMxMDEyMjM5MzUwMDAwMwMUMjAyMi0wNC0yNVQxNTozMDowMFoEBzEwMDAuMDAFBjE1MC4wMA=="
```

## الواجهة

| الدالة | الوظيفة |
| --- | --- |
| `encodeQr(fields)` | الحقول ← نص Base64 جاهز للـ QR |
| `decodeQr(text)` | نص الرمز ← الحقول + الناقص + عدد البايتات |
| `toTlvBytes(fields)` / `decodeTlv(bytes)` | طبقة TLV الخام |
| `isValidVatNumber(vat)` | ١٥ رقم، يبدأ وينتهي بـ 3 |
| `isValidTimestamp(value)` | ISO 8601 مع منطقة زمنية |
| `formatAmount(value)` | مبلغ بمنزلتين عشريتين، من غير `float` |
| `collectIssues(fields)` | كل المشاكل مرة واحدة برسائل عربية |

## المواصفة

| الحقل | Tag | ملاحظات |
| --- | --- | --- |
| اسم البائع | 1 | UTF-8، الطول بالبايتات |
| الرقم الضريبي | 2 | ١٥ رقم |
| وقت الفاتورة | 3 | ISO 8601 |
| الإجمالي مع الضريبة | 4 | منزلتين |
| إجمالي الضريبة | 5 | منزلتين |
| بصمة XML / التوقيع / المفتاح / توقيع الختم | 6–9 | المرحلة الثانية، تحتاج نظام متكامل مع ZATCA |

كل حقل: بايت للـ tag، بايت للطول، ثم قيمة UTF-8. الناتج كله يُرمّز Base64.

**حدود معروفة:** بايت واحد للطول يعني ٢٥٥ بايت كحد أقصى للحقل، وZATCA بيحدد ٧٠٠ حرف للرمز كله. الحقول ٦–٩ مش بتتولد هنا لأنها محتاجة توقيع ECDSA من نظام مُسجّل عند الهيئة؛ المكتبة بتقبلها لو جاية من نظامك وبتضمّها بالترتيب.

## الاختبارات

```bash
npm test
```

١٥ اختباراً:

- إعادة إنتاج مثال ZATCA الرسمي بايت ببايت.
- الطول بالبايتات في اسم عربي (١٠ حروف = ١٩ بايت).
- رفض اسم أطول من ٢٥٥ بايت، برقم ضريبي أو وقت أو مبلغ غير صحيح.
- ترتيب الحقول ٦–٩ عند إضافتها.
- قراءة المثال الرسمي، وإعادة الذهاب والعودة لاسم عربي.
- الإبلاغ عن الحقول الناقصة، ورفض Base64 غير صالح، ورفض سجل TLV مقطوع.

## ما بُني بمساعدة الذكاء الاصطناعي، وما يجب أن تشرحه بنفسك

الذكاء الاصطناعي كتب معظم الكود الأولي: الترميز، التحقق، الأداة، والاختبارات. ده مذكور صراحةً.

اللي لازم تقدر تشرحه:

- ليه الطول بالبايتات مش بالحروف، وإيه اللي بيحصل للرمز لو غلطت.
- إزاي TLV بيشتغل، وليه بايت واحد للطول معناه حد ٢٥٥ بايت.
- ليه الحقول ٦–٩ محتاجة نظام موقّع، وإيه الفرق بين المرحلة الأولى والثانية.
- ليه المبالغ نصوص منزلتين مش أرقام عشرية.

المثال الرسمي وحقول ZATCA من دليل الهيئة: [QRCodeCreation.pdf](https://zatca.gov.sa/en/E-Invoicing/SystemsDevelopers/Documents/QRCodeCreation.pdf).

الأداة مساعدة تطوير وليست بديلاً عن نظام فوترة معتمد.

## الترخيص

MIT — انظر [LICENSE](LICENSE).
