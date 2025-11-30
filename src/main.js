import { initializeApp } from "firebase/app";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  signOut
} from "firebase/auth";
import {
  getFirestore,
  doc,
  setDoc,
  updateDoc,
  getDoc,
  getDocs,
  collection,
  addDoc,
  increment,
  serverTimestamp,
  query,
  orderBy,
  limit
} from "firebase/firestore";

// ------------------------------
// CONFIG FIREBASE
// ------------------------------
const firebaseConfig = {
  apiKey: "AIzaSyC3JxRIsw83WOMU_EQ9L3oAAs--C2iCm8k",
  authDomain: "myscanner-24285.firebaseapp.com",
  projectId: "myscanner-24285",
  storageBucket: "myscanner-24285.firebasestorage.app",
  messagingSenderId: "448179961388",
  appId: "1:448179961388:web:660f1e65786cef24a85b89"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// ------------------------------
// ELEMENTS HTML
// ------------------------------
const homePage = document.getElementById("home-page");
const loginPage = document.getElementById("login-page");
const signupPage = document.getElementById("signup-page");
const dashboardPage = document.getElementById("dashboard-page");

const usersSection = document.getElementById("users-section");
const scannerSection = document.getElementById("scanner-section");

const usersList = document.getElementById("users-list");
const scanResult = document.getElementById("scan-result");
const videoEl = document.getElementById("camera");
const currentScoreEl = document.getElementById("current-score");

const signupMessage = document.getElementById("signup-message");
const loginMessage = document.getElementById("login-message");

if (!homePage || !loginPage || !signupPage || !dashboardPage) {
  console.error("Un ou plusieurs éléments de page HTML sont manquants.");
}

document.addEventListener("DOMContentLoaded", () => {

  // ------------------------------
  // NAVIGATION
  // ------------------------------
  function hideAllPages() {
    [homePage, loginPage, signupPage, dashboardPage].forEach(p => p.style.display = "none");
    if (usersSection) usersSection.style.display = "none";
    if (scannerSection) scannerSection.style.display = "none";
  }

  function show(section) {
    hideAllPages();
    section.style.display = "block";
  }

  const goLoginBtn = document.getElementById("go-login");
  const goSignupBtn = document.getElementById("go-signup");
  if (goLoginBtn) goLoginBtn.addEventListener("click", () => show(loginPage));
  if (goSignupBtn) goSignupBtn.addEventListener("click", () => show(signupPage));
  document.querySelectorAll(".back-home").forEach(btn => btn.addEventListener("click", () => show(homePage)));

  // ------------------------------
  // SIGNUP
  // ------------------------------
  const signupForm = document.getElementById("signup-form");
  if (signupForm) {
    signupForm.addEventListener("submit", async e => {
      e.preventDefault();
      const email = document.getElementById("signup-email").value.trim();
      const password = document.getElementById("signup-password").value.trim();
      if (!email || !password) {
        signupMessage.style.color = "red";
        signupMessage.textContent = "Email et mot de passe requis.";
        return;
      }
      try {
        const uc = await createUserWithEmailAndPassword(auth, email, password);
        const user = uc.user;
        await sendEmailVerification(user);
        await setDoc(doc(db, "users", user.uid), {
          email: user.email,
          score: 0,
          createdAt: serverTimestamp()
        });
        signupMessage.style.color = "green";
        signupMessage.textContent = `Compte créé pour ${email}. Vérifiez votre email.`;
        signupForm.reset();
      } catch (err) {
        console.error("Signup error:", err);
        signupMessage.style.color = "red";
        signupMessage.textContent = err.message || "Erreur à la création du compte.";
      }
    });
  }

  // ------------------------------
  // LOGIN
  // ------------------------------
  const loginForm = document.getElementById("login-form");
  if (loginForm) {
    loginForm.addEventListener("submit", async e => {
      e.preventDefault();
      const email = document.getElementById("login-email").value.trim();
      const password = document.getElementById("login-password").value.trim();
      if (!email || !password) {
        loginMessage.style.color = "red";
        loginMessage.textContent = "Email et mot de passe requis.";
        return;
      }
      try {
        const uc = await signInWithEmailAndPassword(auth, email, password);
        const user = uc.user;
        if (!user.emailVerified) {
          loginMessage.style.color = "orange";
          loginMessage.textContent = "Email non vérifié. Vérifiez votre boîte mail.";
          return;
        }
        await loadCurrentUserData(user.uid);
        loginMessage.textContent = "";
        loginForm.reset();
        show(dashboardPage);
      } catch (err) {
        console.error("Login error:", err);
        loginMessage.style.color = "red";
        loginMessage.textContent = err.code === "auth/wrong-password" ? "Mot de passe incorrect." :
          err.code === "auth/user-not-found" ? "Utilisateur non trouvé." :
            err.message;
      }
    });
  }

  // ------------------------------
  // LOGOUT
  // ------------------------------
  const logoutBtn = document.getElementById("logout");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", async () => {
      try {
        await signOut(auth);
        stopVideoStream();
        show(homePage);
      } catch (err) {
        console.error("Logout error:", err);
      }
    });
  }

  // ------------------------------
  // LOAD CURRENT USER DATA
  // ------------------------------
  async function loadCurrentUserData(uid) {
    try {
      const userDocRef = doc(db, "users", uid);
      const snap = await getDoc(userDocRef);
      let score = 0;
      if (snap.exists()) {
        const data = snap.data();
        score = typeof data.score === "number" ? data.score : 0;
      } else {
        await setDoc(userDocRef, { email: auth.currentUser?.email || "", score: 0, createdAt: serverTimestamp() });
      }
      if (currentScoreEl) currentScoreEl.textContent = String(score);
      if (auth.currentUser) auth.currentUser.appScore = score;
    } catch (err) {
      console.error("loadCurrentUserData error:", err);
      if (currentScoreEl) currentScoreEl.textContent = "0";
    }
  }

  // ------------------------------
  // VIEW USERS
  // ------------------------------
  const viewUsersBtn = document.getElementById("btn-users");
  if (viewUsersBtn) {
    viewUsersBtn.addEventListener("click", async () => {
      if (usersSection) usersSection.style.display = "block";
      if (scannerSection) scannerSection.style.display = "none";
      if (usersList) usersList.innerHTML = "<p>Chargement...</p>";
      try {
        const q = query(collection(db, "users"), orderBy("score", "desc"), limit(50));
        const snap = await getDocs(q);
        if (!snap.empty) {
          let html = "<ol>";
          snap.forEach(d => {
            const data = d.data();
            html += `<li><strong>${escapeHtml(data.email || "—")}</strong> — Score: ${Number(data.score || 0)}</li>`;
          });
          html += "</ol>";
          usersList.innerHTML = html;
        } else {
          usersList.innerHTML = "<p>Aucun utilisateur trouvé.</p>";
        }
      } catch (err) {
        console.error("view-users error:", err);
        if (usersList) usersList.innerHTML = `<p style="color:red">Erreur: ${err.message}</p>`;
      }
    });
  }

function escapeHtml(str) {
if (!str) return "";
return String(str)
.replace(/&/g, "&")
.replace(/</g, "<")
.replace(/>/g, ">")
.replace(/'/g, "'");
}

  // ------------------------------
  // QR SCANNER
  // ------------------------------
  let videoStream = null;
  let scanIntervalId = null;
  let lastScanned = null;
  let cooldown = false;

  const SCAN_COOLDOWN_MS = 2000;
  const SAME_QR_IGNORE_MS = 3000;

  const scanViewBtn = document.getElementById("btn-scan");
if (scanViewBtn) {
  scanViewBtn.addEventListener("click", () => {
    if (usersSection) usersSection.style.display = "none";
    if (scannerSection) scannerSection.style.display = "block";
  });
}

  async function stopVideoStream() {
    if (scanIntervalId) {
      clearInterval(scanIntervalId);
      scanIntervalId = null;
    }
    if (videoStream) {
      videoStream.getTracks().forEach(t => t.stop());
      videoStream = null;
    }
    if (videoEl) videoEl.srcObject = null;
  }

  function playBeep() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = 880;
      g.gain.value = 0.05;
      o.connect(g);
      g.connect(ctx.destination);
      o.start();
      setTimeout(() => { o.stop(); ctx.close(); }, 120);
    } catch (e) {
      console.warn("Audio unavailable:", e);
    }
  }

  function vibrateShort() {
    if (navigator.vibrate) navigator.vibrate(100);
  }

  const scanBtn = document.getElementById("scan-qr");
  if (scanBtn) {
    scanBtn.addEventListener("click", async () => {
      if (!auth.currentUser) {
        if (scanResult) scanResult.textContent = "Erreur : utilisateur non connecté.";
        return;
      }

      if (usersSection) usersSection.style.display = "none";
      if (scannerSection) scannerSection.style.display = "block";
      if (scanResult) scanResult.textContent = "Initialisation caméra...";

      try {
        await stopVideoStream();
        videoStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (videoEl) {
          videoEl.srcObject = videoStream;
          await videoEl.play();
        }

        if (scanResult) scanResult.textContent = "Place un QR code devant la caméra...";

        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");

        lastScanned = null;
        cooldown = false;

        scanIntervalId = setInterval(async () => {
          if (!videoEl || videoEl.readyState !== videoEl.HAVE_ENOUGH_DATA) return;
          canvas.width = videoEl.videoWidth;
          canvas.height = videoEl.videoHeight;
          ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);

          try {
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const qr = jsQR(imageData.data, canvas.width, canvas.height);
            if (qr && qr.data) {
              const qrText = String(qr.data).trim();
              const now = Date.now();
              if (lastScanned && qrText === lastScanned.value && now - lastScanned.time < SAME_QR_IGNORE_MS) return;
              if (cooldown) return;

              lastScanned = { value: qrText, time: now };
              cooldown = true;
              setTimeout(() => { cooldown = false; }, SCAN_COOLDOWN_MS);

              playBeep();
              vibrateShort();
              if (scanResult) scanResult.textContent = `QR détecté : ${escapeHtml(qrText)}`;

              const userRef = doc(db, "users", auth.currentUser.uid);
              try {
                await updateDoc(userRef, { score: increment(1) });
              } catch (err) {
                if (err?.code === "not-found" || /No document to update/.test(err.message || "")) {
                  await setDoc(userRef, { email: auth.currentUser.email || "", score: 1, createdAt: serverTimestamp() });
                } else {
                  console.error("updateDoc error:", err);
                }
              }

              try {
                await addDoc(collection(db, "users", auth.currentUser.uid, "scans"), {
                  value: qrText,
                  scannedAt: serverTimestamp()
                });
              } catch (err) {
                console.error("save scan error:", err);
              }

              try {
                const refreshed = await getDoc(userRef);
                const newScore = refreshed.exists() ? Number(refreshed.data().score || 0) : 0;
                if (currentScoreEl) currentScoreEl.textContent = String(newScore);
                if (auth.currentUser) auth.currentUser.appScore = newScore;
              } catch (err) {
                console.error("refresh score error:", err);
              }
            }
          } catch (err) {
            console.error("scan loop error:", err);
          }
        }, 250);

      } catch (err) {
        console.error("Scanner init error:", err);
        if (scanResult) scanResult.textContent = "Erreur caméra : " + (err.message || err);
      }
    });


  }

  window.addEventListener("beforeunload", () => stopVideoStream());

});
