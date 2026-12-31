import { MessageCircle } from "lucide-react";
import { useState } from "react";
import { Sheet } from "./Sheet";

/* 顶栏「联系我」按钮：电脑端显示文字，手机端收成小气泡图标排在最右侧；点击弹出管理员微信二维码。 */
export function ContactButton() {
  const [open, setOpen] = useState(false);
  const [ok, setOk] = useState(true);
  if (!ok) return null;
  return (
    <>
      <button
        type="button"
        className="contact-btn"
        onClick={() => setOpen(true)}
        aria-label="联系我"
        title="联系我"
      >
        <MessageCircle size={19} className="contact-ico" aria-hidden="true" />
        <span className="contact-label">联系我</span>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} label="联系我" className="contact-sheet">
        <div className="contact-modal">
          <h2>联系我</h2>
          <img
            src={`${import.meta.env.BASE_URL}brand/admin-qr.jpg`}
            alt="微信二维码"
            onError={() => {
              setOk(false);
              setOpen(false);
            }}
          />
          <p className="admin-how">电脑上：用手机微信「扫一扫」；手机上：长按二维码识别</p>
        </div>
      </Sheet>
    </>
  );
}

/* 管理员的微信二维码（和小程序一样）：老师注册要邀请码、有问题提建议，都扫码加管理员微信。
   图在 public/brand/admin-qr.jpg，开源导出时拿掉；没有这张图就整块不显示。 */
export function AdminContact({ tip }: { tip: React.ReactNode }) {
  const [ok, setOk] = useState(true);
  if (!ok) return null;
  return (
    <div className="admin-contact">
      <p className="admin-tip">{tip}</p>
      <img
        src={`${import.meta.env.BASE_URL}brand/admin-qr.jpg`}
        alt="管理员的微信二维码"
        loading="lazy"
        onError={() => setOk(false)}
      />
      <p className="admin-how">电脑上：用手机微信「扫一扫」；手机上：长按二维码识别</p>
    </div>
  );
}

/* 学生端、游客端的「提意见」卡片（「我的」最下面、「关于」页）：二维码加载不出来（开源版没有这张图）就整张卡不显示 */
export function FeedbackPanel() {
  const [ok, setOk] = useState(true);
  if (!ok) return null;
  return (
    <section className="panel feedback-panel" id="feedback">
      <h3 className="eyebrow">提意见</h3>
      <p className="muted">哪里不好用、哪里有错、想要什么新功能，都欢迎告诉管理员。</p>
      <div className="admin-contact">
        <p className="admin-tip">扫下面的二维码，加管理员微信</p>
        <img
          src={`${import.meta.env.BASE_URL}brand/admin-qr.jpg`}
          alt="管理员的微信二维码"
          loading="lazy"
          onError={() => setOk(false)}
        />
        <p className="admin-how">电脑上：用手机微信「扫一扫」；手机上：长按二维码识别</p>
      </div>
    </section>
  );
}
