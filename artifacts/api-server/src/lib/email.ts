import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";

let _transporter: Transporter | null = null;

export function getTransporter(): Transporter | null {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) {
    console.warn("[Email] GMAIL_USER or GMAIL_APP_PASSWORD is not set — email sending disabled");
    return null;
  }
  if (!_transporter) {
    _transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 587,
      secure: false,
      auth: { user, pass },
      tls: { rejectUnauthorized: false },
    });
    console.log(`[Email] Nodemailer transporter created for ${user} via smtp.gmail.com:587`);
  }
  return _transporter;
}

export function isEmailConfigured(): boolean {
  return !!(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);
}

const FROM = () => `"Velora" <${process.env.GMAIL_USER ?? "noreply@velora.app"}>`;

function baseTemplate(content: string): string {
  return `
<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800&display=swap');
    * { margin:0; padding:0; box-sizing:border-box; }
    body { background:#0a0a0c; font-family:'Tajawal',Arial,sans-serif; direction:rtl; }
    .wrapper { max-width:520px; margin:32px auto; background:linear-gradient(160deg,#18181c 0%,#121214 100%); border-radius:24px; overflow:hidden; box-shadow:0 8px 48px rgba(0,0,0,0.60),0 0 0 1px rgba(255,255,255,0.06); }
    .header { padding:36px 32px 28px; text-align:center; border-bottom:1px solid rgba(255,255,255,0.06); }
    .header .brand { font-size:11px; font-weight:700; letter-spacing:0.22em; color:rgba(255,255,255,0.32); text-transform:uppercase; margin-bottom:12px; }
    .header h1 { color:#ffffff; font-size:32px; font-weight:800; letter-spacing:-0.04em; }
    .header p  { color:rgba(255,255,255,0.38); font-size:13px; margin-top:6px; }
    .body { padding:32px; }
    .otp-box { background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.10); border-radius:20px; padding:28px 24px; text-align:center; margin:24px 0; }
    .otp-box .code { font-size:44px; font-weight:800; letter-spacing:14px; color:#ffffff; font-family:monospace; text-shadow:0 0 32px rgba(255,255,255,0.18); }
    .otp-box .hint { color:rgba(255,255,255,0.38); font-size:13px; margin-top:10px; }
    .info-box { background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); border-radius:16px; padding:20px 22px; margin:20px 0; }
    .info-box p  { color:rgba(255,255,255,0.65); font-size:14px; line-height:1.75; }
    .badge { display:inline-block; padding:5px 14px; border-radius:100px; font-size:12px; font-weight:700; }
    .badge-warn  { background:rgba(255,159,10,0.15); color:#ff9f0a; border:1px solid rgba(255,159,10,0.25); }
    .badge-alert { background:rgba(255,59,48,0.12); color:#ff453a; border:1px solid rgba(255,59,48,0.22); }
    .badge-ok    { background:rgba(52,199,89,0.12); color:#34c759; border:1px solid rgba(52,199,89,0.22); }
    .footer { background:rgba(255,255,255,0.02); padding:20px 32px; text-align:center; border-top:1px solid rgba(255,255,255,0.05); }
    .footer p { color:rgba(255,255,255,0.22); font-size:12px; line-height:1.7; }
    h2 { color:#ffffff; font-size:20px; font-weight:700; margin-bottom:10px; }
    p  { color:rgba(255,255,255,0.62); font-size:14px; line-height:1.75; }
    strong { color:rgba(255,255,255,0.90); }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="header">
      <div class="brand">منصة التجارة الإلكترونية</div>
      <h1>Velora</h1>
      <p>تعلم، سوّق، وبيع بذكاء</p>
    </div>
    <div class="body">${content}</div>
    <div class="footer">
      <p>هذا البريد أُرسل تلقائياً من منصة Velora.<br/>لا تشارك كود التحقق مع أي شخص.</p>
    </div>
  </div>
</body>
</html>`.trim();
}

export async function sendActivationKeyDelivery(email: string, username: string, activationKey: string): Promise<boolean> {
  console.log(`[Email] Sending activation key delivery to ${email}`);
  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1.0"/>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800;900&display=swap');
    *{margin:0;padding:0;box-sizing:border-box;}
    body{background:#07070a;font-family:'Tajawal',Arial,sans-serif;direction:rtl;-webkit-font-smoothing:antialiased;}
    .shell{max-width:540px;margin:28px auto;border-radius:28px;overflow:hidden;box-shadow:0 0 0 1px rgba(255,255,255,0.07),0 32px 80px rgba(0,0,0,0.70);}
    .hero{background:linear-gradient(145deg,#111114 0%,#0d0d10 55%,#121218 100%);padding:44px 36px 36px;text-align:center;position:relative;border-bottom:1px solid rgba(255,255,255,0.055);}
    .hero::before{content:'';position:absolute;top:-60px;left:50%;transform:translateX(-50%);width:280px;height:280px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,0.025) 0%,transparent 70%);pointer-events:none;}
    .brand-tag{display:inline-block;font-size:10px;font-weight:700;letter-spacing:0.24em;color:rgba(255,255,255,0.28);text-transform:uppercase;margin-bottom:18px;padding:4px 12px;border-radius:100px;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.08);}
    .hero h1{font-size:38px;font-weight:900;color:#ffffff;letter-spacing:-0.05em;line-height:1.05;margin-bottom:8px;}
    .hero p{font-size:14px;color:rgba(255,255,255,0.42);letter-spacing:0.01em;}
    .body{background:linear-gradient(180deg,#0e0e12 0%,#0b0b0e 100%);padding:36px;}
    .greet{font-size:18px;font-weight:700;color:#ffffff;margin-bottom:6px;}
    .greet-sub{font-size:14px;color:rgba(255,255,255,0.46);line-height:1.7;margin-bottom:28px;}
    .key-wrap{background:rgba(255,255,255,0.035);border:1px solid rgba(255,255,255,0.09);border-radius:22px;padding:32px 28px;text-align:center;margin-bottom:24px;position:relative;overflow:hidden;}
    .key-wrap::before{content:'';position:absolute;top:0;left:0;right:0;height:1px;background:linear-gradient(90deg,transparent,rgba(255,255,255,0.12) 40%,rgba(255,255,255,0.16) 50%,rgba(255,255,255,0.12) 60%,transparent);}
    .key-label{font-size:10px;font-weight:700;letter-spacing:0.22em;color:rgba(255,255,255,0.30);text-transform:uppercase;margin-bottom:18px;}
    .key-code{font-size:32px;font-weight:800;letter-spacing:8px;color:#ffffff;font-family:'Courier New',monospace;text-shadow:0 0 40px rgba(255,255,255,0.14);margin-bottom:16px;}
    .key-hint{font-size:12px;color:rgba(255,255,255,0.36);background:rgba(255,255,255,0.04);border-radius:100px;display:inline-block;padding:5px 16px;border:1px solid rgba(255,255,255,0.07);}
    .steps{margin-bottom:24px;}
    .steps-title{font-size:11px;font-weight:700;letter-spacing:0.16em;color:rgba(255,255,255,0.32);text-transform:uppercase;margin-bottom:14px;}
    .step{display:flex;align-items:flex-start;gap:12px;padding:12px 0;border-bottom:1px solid rgba(255,255,255,0.05);}
    .step:last-child{border-bottom:none;}
    .step-num{width:24px;height:24px;border-radius:8px;background:rgba(255,255,255,0.07);border:1px solid rgba(255,255,255,0.10);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:rgba(255,255,255,0.60);flex-shrink:0;margin-top:1px;}
    .step-text{font-size:13px;color:rgba(255,255,255,0.58);line-height:1.6;}
    .step-text strong{color:rgba(255,255,255,0.85);font-weight:600;}
    .notice{font-size:12px;color:rgba(255,255,255,0.22);line-height:1.7;}
    .footer{background:#080809;padding:22px 36px;text-align:center;border-top:1px solid rgba(255,255,255,0.045);}
    .footer p{font-size:11px;color:rgba(255,255,255,0.18);line-height:1.8;}
  </style>
</head>
<body>
  <div class="shell">
    <div class="hero">
      <div class="brand-tag">منصة التجارة الإلكترونية</div>
      <h1>Velora</h1>
      <p>تعلم، سوّق، وبيع بذكاء</p>
    </div>
    <div class="body">
      <p class="greet">مرحباً <strong style="color:#fff;">${username}</strong></p>
      <p class="greet-sub">مفتاح تفعيل Velora الخاص بك جاهز. أدخله في الإعدادات لتفتح كامل المنصة وتبدأ رحلتك في التجارة الإلكترونية.</p>
      <div class="key-wrap">
        <div class="key-label">مفتاح التفعيل</div>
        <div class="key-code">${activationKey}</div>
        <span class="key-hint">صالح لمدة 30 يوم بعد التفعيل</span>
      </div>
      <div class="steps">
        <p class="steps-title">كيف تفعّل</p>
        <div class="step">
          <div class="step-num">1</div>
          <p class="step-text">افتح التطبيق واذهب لـ<strong>الإعدادات</strong></p>
        </div>
        <div class="step">
          <div class="step-num">2</div>
          <p class="step-text">اضغط على <strong>تفعيل الاشتراك</strong> وأدخل المفتاح</p>
        </div>
        <div class="step">
          <div class="step-num">3</div>
          <p class="step-text">استمتع بجميع الدروس، المخزون، والأدوات <strong>بدون قيود</strong></p>
        </div>
      </div>
      <p class="notice">إذا ما طلبتش هذا المفتاح، تجاهل هذا البريد. للمساعدة تواصل معنا عبر التطبيق.</p>
    </div>
    <div class="footer">
      <p>هذا البريد أُرسل تلقائياً من منصة Velora.<br/>لا تشارك مفتاح التفعيل مع أي شخص.</p>
    </div>
  </div>
</body>
</html>`;
  return send(email, `مفتاح تفعيل Velora الخاص بك — ${activationKey}`, html);
}

export async function sendBroadcastEmail(email: string, username: string, subject: string, message: string): Promise<boolean> {
  const content = `
    <h2>${subject}</h2>
    <p>مرحباً <strong>${username}</strong>،</p>
    <div class="info-box" style="margin-top:20px;">
      <p style="white-space:pre-line;">${message}</p>
    </div>
  `;
  return send(email, subject, baseTemplate(content));
}

async function send(to: string, subject: string, html: string): Promise<boolean> {
  const transporter = getTransporter();
  if (!transporter) {
    console.error(`[Email] Cannot send — transporter not configured. Recipient: ${to} Subject: "${subject}"`);
    return false;
  }
  try {
    console.log(`[Email] Sending "${subject}" to ${to}...`);
    await transporter.sendMail({ from: FROM(), to, subject, html });
    console.log(`[Email] Successfully sent "${subject}" to ${to}`);
    return true;
  } catch (err: any) {
    console.error(`[Email] Failed to send "${subject}" to ${to} — ${err?.message ?? err}`);
    console.error("[Email] Error details:", err);
    return false;
  }
}

export async function sendSignupVerification(email: string, code: string, username?: string): Promise<boolean> {
  console.log(`[Email] Sending signup verification to ${email}`);
  const content = `
    <h2>مرحباً ${username ? `<strong>${username}</strong>` : "بيك"}</h2>
    <p>شكراً على التسجيل في Velora. أدخل الكود التالي لتفعيل حسابك:</p>
    <div class="otp-box">
      <div class="code">${code}</div>
      <p class="hint">صالح لمدة 10 دقائق</p>
    </div>
    <div class="info-box">
      <p>إذا ما طلبتش هذا الكود، تجاهل هذا البريد.</p>
    </div>
  `;
  return send(email, `${code} - كود التحقق من Velora`, baseTemplate(content));
}

export async function sendPasswordReset(email: string, code: string): Promise<boolean> {
  console.log(`[Email] Sending password reset to ${email}`);
  const content = `
    <h2>إعادة تعيين كلمة المرور</h2>
    <p>طلبت إعادة تعيين كلمة المرور لحسابك في Velora. استخدم الكود التالي:</p>
    <div class="otp-box">
      <div class="code">${code}</div>
      <p class="hint">صالح لمدة 10 دقائق فقط</p>
    </div>
    <div class="info-box">
      <p>إذا ما طلبتش إعادة التعيين، تجاهل هذا البريد وتأكد من أمان حسابك.</p>
    </div>
  `;
  return send(email, `${code} - إعادة تعيين كلمة المرور Velora`, baseTemplate(content));
}

export async function sendEmailChangeVerification(email: string, code: string): Promise<boolean> {
  console.log(`[Email] Sending email change verification to ${email}`);
  const content = `
    <h2>تغيير البريد الإلكتروني</h2>
    <p>طلبت تغيير بريدك الإلكتروني في Velora. أدخل الكود التالي لتأكيد البريد الجديد:</p>
    <div class="otp-box">
      <div class="code">${code}</div>
      <p class="hint">صالح لمدة 10 دقائق</p>
    </div>
    <div class="info-box">
      <p>إذا ما طلبتش هذا التغيير، تواصل معنا فوراً.</p>
    </div>
  `;
  return send(email, `${code} - تأكيد تغيير البريد الإلكتروني Velora`, baseTemplate(content));
}

export async function sendSubscriptionExpiringSoon(email: string, username: string, daysLeft: number, expiresAt: Date): Promise<boolean> {
  console.log(`[Email] Sending subscription expiry warning to ${email} (${daysLeft} days left)`);
  const dateStr = expiresAt.toLocaleDateString("ar-TN", { day: "numeric", month: "long", year: "numeric" });
  const content = `
    <h2>تنبيه: اشتراكك يوشك على الانتهاء</h2>
    <p>مرحباً <strong>${username}</strong>،</p>
    <p style="margin-top:12px;">اشتراكك في <strong>Velora</strong> سينتهي خلال <strong>${daysLeft} ${daysLeft === 1 ? "يوم" : "أيام"}</strong> — بتاريخ <strong>${dateStr}</strong>.</p>
    <div class="info-box" style="margin-top:20px;">
      <span class="badge badge-warn">تنبيه تلقائي</span>
      <p style="margin-top:10px;">جدد اشتراكك الآن لتواصل استمتاعك بجميع الدروس والأدوات.</p>
      <p style="margin-top:8px; color:#8e8e93; font-size:13px;">تواصل معنا للحصول على مفتاح تفعيل جديد.</p>
    </div>
  `;
  return send(email, `تنبيه: اشتراكك في Velora سينتهي خلال ${daysLeft} ${daysLeft === 1 ? "يوم" : "أيام"}`, baseTemplate(content));
}

export async function sendSubscriptionExpired(email: string, username: string): Promise<boolean> {
  console.log(`[Email] Sending subscription expired notice to ${email}`);
  const content = `
    <h2>انتهى اشتراكك في Velora</h2>
    <p>مرحباً <strong>${username}</strong>،</p>
    <p style="margin-top:12px;">للأسف، انتهت مدة اشتراكك في <strong>Velora</strong>. لم يعد بإمكانك الوصول للمحتوى المدفوع.</p>
    <div class="info-box" style="margin-top:20px;">
      <span class="badge badge-alert">اشتراك منتهي</span>
      <p style="margin-top:10px;">جدد اشتراكك الآن بمفتاح تفعيل جديد لتواصل تعلمك.</p>
      <p style="margin-top:8px; color:#8e8e93; font-size:13px;">تواصل معنا عبر التطبيق لطلب مفتاح.</p>
    </div>
  `;
  return send(email, `اشتراكك في Velora انتهى - جدد الآن`, baseTemplate(content));
}

export async function sendSubscriptionActivated(email: string, username: string, expiresAt: Date, durationDays: number): Promise<boolean> {
  console.log(`[Email] Sending subscription activated confirmation to ${email}`);
  const dateStr = expiresAt.toLocaleDateString("ar-TN", { day: "numeric", month: "long", year: "numeric" });
  const content = `
    <h2>تم تفعيل اشتراكك بنجاح</h2>
    <p>مرحباً <strong>${username}</strong>،</p>
    <p style="margin-top:12px;">تم تفعيل اشتراكك في <strong>Velora</strong> بنجاح لمدة <strong>${durationDays} يوم</strong>.</p>
    <div class="info-box" style="margin-top:20px;">
      <span class="badge badge-ok">اشتراك نشط</span>
      <p style="margin-top:10px;">اشتراكك صالح حتى: <strong>${dateStr}</strong></p>
      <p style="margin-top:8px;">استمتع بجميع الدروس والأدوات بدون قيود.</p>
    </div>
  `;
  return send(email, `تم تفعيل اشتراكك في Velora`, baseTemplate(content));
}

export async function sendKeyRequestNotification(adminEmail: string, username: string, name: string, contact: string): Promise<boolean> {
  console.log(`[Email] Sending key request notification to admin (${adminEmail}) for user ${username}`);
  const content = `
    <h2>طلب مفتاح تفعيل جديد</h2>
    <p>مستخدم جديد يطلب مفتاح تفعيل:</p>
    <div class="info-box" style="margin-top:16px;">
      <p><strong>اسم المستخدم (Velora):</strong> ${username}</p>
      <p style="margin-top:6px;"><strong>الاسم الكامل:</strong> ${name}</p>
      <p style="margin-top:6px;"><strong>وسيلة التواصل:</strong> ${contact}</p>
      <p style="margin-top:6px;"><strong>الوقت:</strong> ${new Date().toLocaleString("ar-TN")}</p>
    </div>
  `;
  return send(adminEmail, `طلب مفتاح تفعيل من ${name} - Velora`, baseTemplate(content));
}
