import { getCurrentUser, logoutUser, syncCurrentUser } from "../../account/auth.js";

const SIDEBAR_STATE_KEY = "study_web_sidebar_open";

// === AUTH GUARD: Chặn truy cập toàn bộ các trang ngoài /account/ nếu chưa đăng nhập ===
(function enforceAuthGuard() {
  const isInsideAccount = window.location.pathname.includes("/account/");
  if (isInsideAccount) return;
  // Hỏi server xem cookie phiên còn hợp lệ không; không hợp lệ thì chuyển sang trang đăng nhập
  syncCurrentUser({ redirectOnUnauth: true });
})();

export function initSidebar(defaultOpen = true) {
  const side = document.querySelector(".side");
  const main = document.querySelector(".app > main");
  if (!side || !main) return;

  const currentUser = getCurrentUser();
  const isInsideAccount = window.location.pathname.includes("/account/");

  // Ngăn render tiếp nếu đang chờ trình duyệt chuyển hướng sang trang login
  if (!isInsideAccount && !currentUser) return;

  // Ưu tiên lấy trạng thái người dùng đã chọn trước đó; nếu chưa từng bấm tắt thì mặc định luôn mở
  const savedState = sessionStorage.getItem(SIDEBAR_STATE_KEY);
  const isOpen = savedState !== null ? savedState === "true" : defaultOpen;

  if (savedState === null) {
    sessionStorage.setItem(SIDEBAR_STATE_KEY, String(isOpen));
  }

  document.body.classList.toggle("sidebar-closed", !isOpen);

  // 1. Cập nhật ảnh logo.jpeg + Favicon và bọc cùng nút Đóng vào .side-top
  const logoSrc = isInsideAccount ? "../assets/logo.jpeg" : "./assets/logo.jpeg";

  const imgForIcon = new Image();
  imgForIcon.src = logoSrc;
  imgForIcon.onload = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext("2d");

    ctx.beginPath();
    ctx.arc(32, 32, 32, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(imgForIcon, 0, 0, 64, 64);

    let favicon = document.querySelector("link[rel*='icon']");
    if (!favicon) {
      favicon = document.createElement("link");
      favicon.rel = "icon";
      document.head.appendChild(favicon);
    }
    favicon.href = canvas.toDataURL("image/png");
  };

  const logoBox = side.querySelector(".logo");
  if (logoBox) {
    const oldIcon = logoBox.querySelector("i");
    const logoImg = document.createElement("img");
    logoImg.src = logoSrc;
    logoImg.alt = "Study Web Logo";
    logoImg.className = "brand-logo-img";

    if (oldIcon) {
      oldIcon.replaceWith(logoImg);
    } else {
      logoBox.prepend(logoImg);
    }

    const topBar = document.createElement("div");
    topBar.className = "side-top";
    logoBox.parentNode.insertBefore(topBar, logoBox);
    topBar.appendChild(logoBox);

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "sidebar-close-btn";
    closeBtn.title = "Thu gọn menu";
    closeBtn.innerHTML = `<i class="ri-menu-fold-line"></i>`;
    closeBtn.onclick = () => {
      document.body.classList.add("sidebar-closed");
      sessionStorage.setItem(SIDEBAR_STATE_KEY, "false");
    };
    topBar.appendChild(closeBtn);
  }

  // 2. Tạo nút Mở gắn ở góc trên cùng bên trái của <main>
  const openBtn = document.createElement("button");
  openBtn.type = "button";
  openBtn.className = "sidebar-open-btn";
  openBtn.title = "Mở thanh điều hướng";
  openBtn.innerHTML = `<i class="ri-menu-unfold-line"></i> Menu`;
  openBtn.onclick = () => {
    document.body.classList.remove("sidebar-closed");
    sessionStorage.setItem(SIDEBAR_STATE_KEY, "true");
  };
  main.prepend(openBtn);

  // 3. Chèn nút Kho lưu trữ & nút Đăng xuất vào ngay sau mục "Hỗ trợ"
  const allLinks = Array.from(side.querySelectorAll("a"));
  const supportLink = allLinks.find(a => a.getAttribute("href")?.includes("support.html"));
  const referenceLink = supportLink || allLinks[0];

  if (referenceLink) {
    const inactiveSample = allLinks.find(a =>
      !a.classList.contains("active") &&
      !a.hasAttribute("aria-current") &&
      a.getAttribute("href") !== window.location.pathname.split("/").pop()
    ) || referenceLink;

    const baseClass = inactiveSample.className
      .replace(/\b(active|selected|current)\b/g, "")
      .trim();

    const prefix = isInsideAccount ? "./" : "./account/";

    // Nút Kho lưu trữ cá nhân
    const accountLink = document.createElement("a");
    accountLink.className = baseClass;
    if (isInsideAccount) {
      accountLink.classList.add("active");
      accountLink.setAttribute("aria-current", "page");
    }
    accountLink.href = `${prefix}vault.html`;
    accountLink.innerHTML = `<i class="ri-folder-user-line"></i> <span>Kho của ${currentUser.displayName}</span>`;

    // Nút Đăng xuất
    const logoutLink = document.createElement("a");
    logoutLink.className = baseClass;
    logoutLink.href = "#logout";
    logoutLink.innerHTML = `<i class="ri-logout-box-r-line"></i> <span>Đăng xuất</span>`;
    logoutLink.onclick = (e) => {
      e.preventDefault();
      logoutUser(`${prefix}login.html`);
    };

    referenceLink.insertAdjacentElement("afterend", accountLink);
    accountLink.insertAdjacentElement("afterend", logoutLink);
  }
}