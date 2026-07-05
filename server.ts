import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import nodemailer from "nodemailer";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";

// Load env variables
dotenv.config();

// Initialize Stripe
const stripe = process.env.STRIPE_SECRET_KEY ? require("stripe")(process.env.STRIPE_SECRET_KEY) : null;

// Initialize Gemini
const ai = new GoogleGenAI({ 
  apiKey: process.env.GEMINI_API_KEY || "",
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

async function startServer() {
  const app = express();
  const PORT = 3000;

  // JSON size limit for base64 file uploads
  app.use(express.json({ limit: "15mb" }));

  // API Route: Create Payment Intent for Stripe
  app.post("/api/create-payment-intent", async (req, res) => {
    try {
      const { amount, currency = "dzd", contractId } = req.body;

      if (!stripe) {
        return res.status(500).json({ error: "Stripe is not configured on the server." });
      }

      // Convert amount to cents/smallest unit (DZD uses 2 decimals usually in Stripe but sometimes it's zero-decimal)
      // Actually DZD is zero-decimal in Stripe.
      const paymentIntent = await stripe.paymentIntents.create({
        amount: Math.round(amount),
        currency: currency,
        metadata: { contractId },
        automatic_payment_methods: { enabled: true },
      });

      res.json({ clientSecret: paymentIntent.client_secret });
    } catch (error: any) {
      console.error("Stripe Error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // API Route: AI Assistant Chat
  app.post("/api/chat", async (req, res) => {
    try {
      const { message, history } = req.body;
      
      if (!process.env.GEMINI_API_KEY) {
        return res.json({ reply: "عذراً، خدمة الذكاء الاصطناعي غير مفعلة حالياً (مفتاح API مفقود). كيف يمكنني مساعدتك يدوياً؟" });
      }

      const chat = ai.chats.create({ 
        model: "gemini-3.5-flash",
        config: {
          systemInstruction: "أنت المساعد الذكي لمنصة DigiRent (ديجي رنت) المتخصصة في الإيجار العقاري في الجزائر. مهمتك هي مساعدة المستخدمين في فهم القوانين العقارية الجزائرية (مثل المرسوم 93-03)، تقديم نصائح حول عقود الإيجار، وشرح كيفية استخدام المنصة. كن ودوداً، مهنياً، ودقيقاً. تحدث باللغة العربية بلهجة مهذبة.",
        },
        history: (history || []).map((msg: any) => ({
          role: msg.sender === 'bot' ? 'model' : 'user',
          parts: [{ text: msg.text }]
        })),
      });

      const response = await chat.sendMessage({ message });
      res.json({ reply: response.text });
    } catch (error) {
      console.error("Gemini Error:", error);
      res.status(500).json({ error: "فشل الاتصال بالذكاء الاصطناعي" });
    }
  });

  // API Route: Send lease contract via email
  app.post("/api/send-contract-email", async (req, res) => {
    try {
      const { pdfBase64, lessorEmail, tenantEmail, lessorName, tenantName, contractId } = req.body;

      if (!lessorEmail && !tenantEmail) {
        return res.status(400).json({ error: "الرجاء إدخال البريد الإلكتروني للمالك أو المستأجر للإرسال." });
      }

      // Build recipe list
      const recipients: string[] = [];
      if (lessorEmail && lessorEmail.trim()) recipients.push(lessorEmail.trim());
      if (tenantEmail && tenantEmail.trim()) recipients.push(tenantEmail.trim());

      let transporter;
      const hasSmtp = process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS;

      if (hasSmtp) {
        transporter = nodemailer.createTransport({
          host: process.env.SMTP_HOST,
          port: parseInt(process.env.SMTP_PORT || "587"),
          secure: process.env.SMTP_PORT === "465",
          auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
          },
        });
      } else {
        console.log("Using nodemailer Ethereal Mail fallback service since SMTP secrets are omitted.");
        const testAccount = await nodemailer.createTestAccount();
        transporter = nodemailer.createTransport({
          host: "smtp.ethereal.email",
          port: 587,
          secure: false,
          auth: {
            user: testAccount.user,
            pass: testAccount.pass,
          },
        });
      }

      const emailHtml = `
        <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; direction: rtl; text-align: right; border: 1px solid #cbd5e1; border-radius: 16px; padding: 28px; max-width: 600px; margin: 0 auto; background-color: #ffffff; box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1);">
          <div style="background-color: #1e293b; padding: 20px; border-radius: 12px; text-align: center; color: white; margin-bottom: 24px;">
            <h2 style="margin: 0; font-size: 22px; font-weight: 800; letter-spacing: -0.5px;">بوابة التوثيق الرقمي - RentDz</h2>
            <p style="margin: 6px 0 0 0; font-size: 13px; color: #94a3b8;">منصة الإيجار القانوني الآمن في الجزائر</p>
          </div>
          <p style="font-size: 16px; color: #0f172a; margin-bottom: 12px; font-weight: bold;">
            السلام عليكم ورحمة الله وبركاته،
          </p>
          <p style="font-size: 14px; color: #334155; line-height: 1.6; margin-bottom: 16px;">
            نسعد بإبلاغكم بأنه تم توليد وإرسال نسخة رسمية ومسجلة من <strong>سند توثيق عقد الإيجار الذكي</strong> المعتمد برقم المعاملة: <span style="font-family: monospace; color: #4f70e5; font-weight: bold;">${contractId || 'Draft-Lease'}</span> والموقع إلكترونياً بين الأطراف المتعاقدة:
          </p>
          <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 18px; margin-bottom: 22px;">
            <table style="width: 100%; text-align: right; border-collapse: collapse; font-size: 13px;">
              <tr>
                <td style="padding: 6px 0; font-weight: bold; color: #64748b; width: 40%;">المؤجر (الطرف الأول):</td>
                <td style="padding: 6px 0; font-weight: 700; color: #0f172a;">${lessorName || 'شاغر ومعد للتوقيع'}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; font-weight: bold; color: #64748b;">المستأجر (الطرف الثاني):</td>
                <td style="padding: 6px 0; font-weight: 700; color: #0f172a;">${tenantName || 'شاغر ومعد للتوقيع'}</td>
              </tr>
              ${recipients.length > 0 ? `
              <tr>
                <td style="padding: 6px 0; font-weight: bold; color: #64748b;">العناوين المستلمة للبريد:</td>
                <td style="padding: 6px 0; color: #4f46e5; direction: ltr;">${recipients.join(", ")}</td>
              </tr>` : ''}
            </table>
          </div>
          <p style="font-size: 14px; color: #334155; line-height: 1.6; margin-bottom: 24px;">
            تجدون مرفقاً في أسفل هذه الرسالة ملف الـ <strong>PDF الكامل للعقد القانوني المستخرج</strong>. يحتوي الملف على الأختام الرقمية وصيغة البصمة الإلكترونية لضمان السلامة التامة وصحة التوقيعين، وهو مطابق لتعريف المرسوم التنفيذي الجزائري 93-03 الخاص بالكراء السكني.
          </p>
          <div style="border-top: 1px solid #e2e8f0; padding-top: 20px; font-size: 11px; color: #64748b; text-align: center;">
            <p style="margin: 0; line-height: 1.5;">هذا بريد إلكتروني رسمي وموثق من نظام بلدية أم البواقي الذكي للتوثيق العقاري.</p>
            <p style="margin: 6px 0 0 0; font-weight: bold; color: #4f46e5; font-size: 12px;">مصلحة الرقابة القانونية ورقمية المعاملات © RentDz 2026</p>
          </div>
        </div>
      `;

      const attachments = [];
      if (pdfBase64) {
        const base64Content = pdfBase64.includes(";base64,") ? pdfBase64.split(";base64,").pop() : pdfBase64;
        attachments.push({
          filename: `RentDz_Contract_${contractId || 'Draft'}.pdf`,
          content: base64Content,
          encoding: "base64"
        });
      }

      const mailOptions = {
        from: process.env.SMTP_FROM || '"RentDz Platform" <noreply@rentdz.com>',
        to: recipients.join(", "),
        subject: `📂 نسخة معتمدة ورسمية من عقد الإيجار الذكي رقم ${contractId || 'مسودة'} | منصة RentDz`,
        html: emailHtml,
        attachments
      };

      const info = await transporter.sendMail(mailOptions);
      console.log("Email sent successfully: %s", info.messageId);

      let previewUrl = "";
      if (!hasSmtp) {
        previewUrl = nodemailer.getTestMessageUrl(info) || "";
        console.log("Ethereal test mailbox link: %s", previewUrl);
      }

      return res.status(200).json({
        success: true,
        messageId: info.messageId,
        previewUrl
      });
    } catch (error) {
      console.error("Email sending failure:", error);
      return res.status(500).json({ error: "حدث خطأ أثناء معالجة وإرسال البريد: " + (error as Error).message });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`RentDz Server running on dynamic port ${PORT}`);
  });
}

startServer();
