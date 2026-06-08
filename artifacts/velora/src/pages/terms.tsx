import { useLocation } from "wouter";
import { motion } from "framer-motion";
import { useLanguage } from "@/contexts/language-context";

export default function Terms() {
  const [, setLocation] = useLocation();
  const { isRTL } = useLanguage();

  return (
    <div className="min-h-[100dvh] w-full flex flex-col items-center" style={{ background: "#f2f2f7" }}>
      <div className="w-full max-w-[430px]">
        <header className="sticky top-0 z-50 px-5 py-4 flex items-center gap-3"
          style={{ background: "rgba(242,242,247,0.93)", backdropFilter: "blur(32px)", borderBottom: "1px solid rgba(0,0,0,0.06)" }}>
          <motion.button onClick={() => setLocation("/register")} whileTap={{ scale: 0.92 }}
            className="w-9 h-9 rounded-2xl flex items-center justify-center text-sm font-bold"
            style={{ background: "rgba(0,0,0,0.06)", color: "#1c1c1e" }}>
            {isRTL ? "›" : "‹"}
          </motion.button>
          <h1 className="text-base font-bold" style={{ color: "#1c1c1e" }}>
            {isRTL ? "الشروط والأحكام" : "Terms & Conditions"}
          </h1>
        </header>

        <div className="px-5 py-6 flex flex-col gap-5" dir={isRTL ? "rtl" : "ltr"}>
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            className="rounded-3xl p-5 flex flex-col gap-4"
            style={{ background: "rgba(255,255,255,0.90)", border: "1px solid rgba(0,0,0,0.06)" }}>

            <div>
              <h2 className="text-base font-bold mb-2" style={{ color: "#1c1c1e" }}>
                {isRTL ? "١. قبول الشروط" : "1. Acceptance of Terms"}
              </h2>
              <p className="text-sm leading-relaxed" style={{ color: "#3c3c43" }}>
                {isRTL
                  ? "باستخدامك لمنصة Velora، فإنك توافق على الالتزام بهذه الشروط والأحكام. إذا كنت لا توافق على أي من هذه الشروط، يرجى عدم استخدام المنصة."
                  : "By using the Velora platform, you agree to be bound by these Terms and Conditions. If you do not agree to any of these terms, please do not use the platform."}
              </p>
            </div>

            <div>
              <h2 className="text-base font-bold mb-2" style={{ color: "#1c1c1e" }}>
                {isRTL ? "٢. طبيعة المنصة" : "2. Nature of the Platform"}
              </h2>
              <p className="text-sm leading-relaxed" style={{ color: "#3c3c43" }}>
                {isRTL
                  ? "Velora هي منصة تعليمية للتداول. المحتوى المقدم هو لأغراض تعليمية فقط ولا يمثل نصيحة مالية أو استثمارية. أي قرارات مالية تتخذها تقع على مسؤوليتك الشخصية."
                  : "Velora is an educational trading platform. All content provided is for educational purposes only and does not constitute financial or investment advice. Any financial decisions you make are your personal responsibility."}
              </p>
            </div>

            <div>
              <h2 className="text-base font-bold mb-2" style={{ color: "#1c1c1e" }}>
                {isRTL ? "٣. الاشتراك والاستخدام" : "3. Subscription & Usage"}
              </h2>
              <p className="text-sm leading-relaxed" style={{ color: "#3c3c43" }}>
                {isRTL
                  ? "الاشتراك في Velora يمنحك وصولاً شخصياً غير قابل للتحويل لمحتوى المنصة. يُحظر مشاركة حسابك أو مفتاح التفعيل مع أشخاص آخرين. كل مفتاح تفعيل صالح لمدة محددة لمستخدم واحد فقط."
                  : "A Velora subscription grants you personal, non-transferable access to platform content. Sharing your account or activation key with others is prohibited. Each activation key is valid for a specified period for one user only."}
              </p>
            </div>

            <div>
              <h2 className="text-base font-bold mb-2" style={{ color: "#1c1c1e" }}>
                {isRTL ? "٤. الخصوصية والبيانات" : "4. Privacy & Data"}
              </h2>
              <p className="text-sm leading-relaxed" style={{ color: "#3c3c43" }}>
                {isRTL
                  ? "نحن نجمع معلوماتك الأساسية (اسم المستخدم، البريد الإلكتروني) لتقديم الخدمة. لا نبيع بياناتك لأطراف ثالثة. بريدك الإلكتروني يُستخدم فقط للتواصل المتعلق بحسابك."
                  : "We collect your basic information (username, email) to provide the service. We do not sell your data to third parties. Your email is used only for account-related communication."}
              </p>
            </div>

            <div>
              <h2 className="text-base font-bold mb-2" style={{ color: "#1c1c1e" }}>
                {isRTL ? "٥. المحتوى التعليمي" : "5. Educational Content"}
              </h2>
              <p className="text-sm leading-relaxed" style={{ color: "#3c3c43" }}>
                {isRTL
                  ? "جميع الدروس والتمارين والمحاكيات على Velora هي لأغراض تعليمية حصراً. النتائج في المحاكي لا تمثل نتائج فعلية في الأسواق المالية. التداول الحقيقي ينطوي على مخاطر خسارة رأس المال."
                  : "All lessons, exercises, and simulators on Velora are for educational purposes only. Simulator results do not represent actual financial market results. Real trading involves risk of capital loss."}
              </p>
            </div>

            <div>
              <h2 className="text-base font-bold mb-2" style={{ color: "#1c1c1e" }}>
                {isRTL ? "٦. تعديل الشروط" : "6. Modification of Terms"}
              </h2>
              <p className="text-sm leading-relaxed" style={{ color: "#3c3c43" }}>
                {isRTL
                  ? "نحتفظ بالحق في تعديل هذه الشروط في أي وقت. سيتم إعلامك بأي تغييرات جوهرية عبر البريد الإلكتروني أو من خلال المنصة. استمرارك في استخدام المنصة بعد أي تغيير يعني قبولك للشروط المعدّلة."
                  : "We reserve the right to modify these terms at any time. You will be notified of any significant changes via email or through the platform. Your continued use of the platform after any change constitutes acceptance of the modified terms."}
              </p>
            </div>

            <div>
              <h2 className="text-base font-bold mb-2" style={{ color: "#1c1c1e" }}>
                {isRTL ? "٧. التواصل معنا" : "7. Contact Us"}
              </h2>
              <p className="text-sm leading-relaxed" style={{ color: "#3c3c43" }}>
                {isRTL
                  ? "للأسئلة حول هذه الشروط، تواصل معنا عبر الدعم الفني في التطبيق."
                  : "For questions about these terms, contact us via the in-app support chat."}
              </p>
            </div>
          </motion.div>

          <motion.button initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }}
            onClick={() => setLocation("/register")} whileTap={{ scale: 0.97 }}
            className="w-full h-14 rounded-3xl text-sm font-bold"
            style={{ background: "rgba(28,28,30,0.90)", color: "white", backdropFilter: "blur(12px)" }}>
            {isRTL ? "فهمت — رجوع للتسجيل" : "Got it — Back to Register"}
          </motion.button>
        </div>
      </div>
    </div>
  );
}
