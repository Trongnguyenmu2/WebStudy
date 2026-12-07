// Thanh menu ngang dùng chung: hiện tên kho cá nhân + nút đăng xuất (theo phiên đăng nhập của server)
import { getCurrentUser, syncCurrentUser, logoutUser } from "../../account/auth.js";

export async function initTopNav(loginUrl = "./account/login.html") {
  const navUser = document.getElementById("navUser");
  const navLogout = document.getElementById("navLogout");
  const setLabel = (me) => { if (navUser && me) navUser.textContent = `Kho của ${me.displayName}`; };

  setLabel(getCurrentUser());            // hiện ngay từ bộ nhớ đệm của tab
  if (navLogout) {
    navLogout.addEventListener("click", (e) => {
      e.preventDefault();
      logoutUser(loginUrl);
    });
  }
  setLabel(await syncCurrentUser());     // rồi xác nhận lại với server
}