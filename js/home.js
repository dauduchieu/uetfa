let googleTokenClient;
const GOOGLE_CLIENT_ID = "1083851729192-2qcgcj4omt8ose6km92j7iqrlvgmm32a.apps.googleusercontent.com"; // ID của bạn

const app = MiniCSR.createApp({
    data: {
        // --- VIEW STATE ---
        currentPage: "forum", // Mặc định vào forum
        
        // --- AUTH STATE (QUAN TRỌNG: Chỉ khai báo ở data, không khai báo chồng chéo) ---
        isLoggedIn: false,
        isShowAuthPopup: false, // Biến tổng điều khiển popup hiện/ẩn
        isLoginMode: true,      // true = Login Form, false = Register Form
        authError: "",

        // --- USER INFO ---
        token: "",
        userFullname: "",
        userUsername: "",
        userEmail: "",
        userAvatar: "https://ui-avatars.com/api/?name=User&background=random", 

        // --- FORM MODELS ---
        loginUser: "",
        loginPass: "",
        regUser: "",
        regFullname: "",
        regEmail: "",
        regPass: "",

        userRole: "",

        toasts: []
    },

    computed: {
        // Các biến boolean để điều khiển giao diện
        notLoggedIn: state => !state.isLoggedIn,
        isRegisterMode: state => !state.isLoginMode, // Để đảo ngược logic hiển thị form
        
        // Active menu class
        isForumPage: state => state.currentPage === 'forum',
        isAssistantPage: state => state.currentPage === 'assistant',
        isAdmin: state => state.isLoggedIn && state.userRole === 'ADMIN',
        isUserManagerPage: state => state.currentPage === 'user_manager',
        isRagManagerPage: state => state.currentPage === 'rag_manager',
    },

    method: {
        // --- 1. POPUP CONTROL ---
        openLogin: (state, e) => {
            if(e) e.preventDefault();
            state.authError = "";
            state.isLoginMode = true;
            state.isShowAuthPopup = true;
        },

        openRegister: (state, e) => {
            if(e) e.preventDefault();
            state.authError = "";
            state.isLoginMode = false;
            state.isShowAuthPopup = true; // Kích hoạt class .show
        },

        closeAuthPopup: (state, e) => {
            if(e) e.preventDefault();
            state.isShowAuthPopup = false;
        },

        switchToRegister: (state, e) => {
            if(e) e.preventDefault();
            state.authError = "";
            state.isLoginMode = false;
        },

        switchToLogin: (state, e) => {
            if(e) e.preventDefault();
            state.authError = "";
            state.isLoginMode = true;
        },

        removeToast: (state, e, item, index) => {
            if(e) e.preventDefault();
            state.toasts.splice(index, 1);
            state.toasts = [...state.toasts]; 
        },
        
        addToast: (state, type, title, message, duration = 3000) => {
            const id = Date.now();
            const newToast = {
                id,
                type,
                title,
                message,
                isSuccess: type === 'success',
                isError: type === 'error',
                isInfo: type === 'info'
            };

            state.toasts = [newToast, ...state.toasts];

            setTimeout(() => {
                const currentIdx = state.toasts.findIndex(t => t.id === id);
                if (currentIdx !== -1) {
                    state.toasts.splice(currentIdx, 1);
                    state.toasts = [...state.toasts];
                }
            }, duration);
        },

        checkLoginAndNavToAssistant: (state, e) => {
            if (e) e.preventDefault();

            if (state.isLoggedIn) {
                window.location.hash = "/assistant";
            } else {
                app.method.openLogin(state); 
            }
        },

        // --- 2. AUTH ACTIONS ---
        login: async (state, e) => {
            if (e) e.preventDefault();
            state.authError = "";
        
            if (!state.loginUser || !state.loginPass) {
                state.authError = "Vui lòng điền đầy đủ thông tin!";
                return;
            }
        
            try {
                const response = await callAPI(`${GATEWAY}/auth/login`, "POST", {
                    username_or_email: state.loginUser,
                    password: state.loginPass
                });
        
                if (response.ok && response.data) {
                    showToast("success", "Thành công", "Đăng nhập thành công!");
                    app.method.handleLoginSuccess(state, response.data);

                    state.loginUser = "";
                    state.loginPass = "";

                    window.location.hash = "/forum";
                } else {
                    const serverMsg = response.data?.message;
        
                    if (serverMsg === "Invalid credentials") {
                        state.authError = "Tên đăng nhập hoặc mật khẩu không chính xác!";
                        state.loginPass = "";
                    } else if (serverMsg === "User is banned") {
                        state.authError = "Tài khoản của bạn đã bị khóa.";
                        state.loginUser = "";
                        state.loginPass = "";
                    } else if (serverMsg === "Missing username/email or password") {
                        state.authError = "Vui lòng nhập đầy đủ thông tin!";
                    } else {
                        console.error("Login Error:", serverMsg);
                        state.authError = "Lỗi hệ thống, vui lòng thử lại sau!";
                    }
                }
            } catch (err) {
                console.error(err);
                state.authError = "Lỗi kết nối mạng!";
            }
        },

        register: async (state, e) => {
            if (e) e.preventDefault();
            state.authError = "";

            if (!state.regUser || state.regUser.trim() === "") {
                state.authError = "Vui lòng nhập tên đăng nhập!";
                return;
            }
            
            if (!state.regFullname || state.regFullname.trim() === "") {
                state.authError = "Vui lòng nhập họ và tên!";
                return;
            }
        
            if (!state.regEmail || state.regEmail.trim() === "") {
                state.authError = "Vui lòng nhập địa chỉ email!";
                return;
            }
        
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(state.regEmail)) {
                state.authError = "Địa chỉ email không hợp lệ!";
                return;
            }
        
            if (!state.regPass || state.regPass.trim() === "") {
                state.authError = "Vui lòng nhập mật khẩu!";
                return;
            }

            const response = await callAPI(`${GATEWAY}/auth/register`, "POST", {
                username: state.regUser,
                password: state.regPass,
                email: state.regEmail,
                fullname: state.regFullname
            });

            if (response.ok) {
                showToast("success", "Thành công", "Đăng kí thành công!");
                state.isLoginMode = true;
                state.regPass = "";

                state.loginUser = state.regUser;
            } else {
                const msg = response.data?.message;
                if (msg === "Username or Email already exists") {
                    state.authError = "Tên đăng nhập đã tồn tại!";
                } else if (msg === "Missing required fields") {
                    state.authError = "Vui lòng điền đầy đủ thông tin!";
                } else {
                    state.authError = msg || "Đăng ký thất bại!";
                }
            }
        },

        logout: (state, e) => {
            if (e) e.preventDefault();
            MiniCSR.cookies.remove(AUTH_COOKIES_KEY);
            state.isLoggedIn = false;
            state.token = "";
            state.userFullname = "";
            AUTH_INFO.token = "";
            AUTH_INFO.username = "";
            state.userRole = "";
            state.userUsername = "";

            window.location.hash = "/forum";
        },

        // --- 3. GOOGLE AUTH ---
        loginByGoogle: (state, e) => {
            if (e) e.preventDefault();
            state.authError = "";
            
            if (googleTokenClient) {
                googleTokenClient.requestAccessToken();
                console.log("Requesting Google Token...");
            } else {
                state.authError = "Chưa kết nối được Google. Vui lòng F5 lại trang!";
            }
        },

        handleGoogleCallback: async (state, tokenResponse) => {
            console.log("Google Token Received");
            try {
                const googleAccessToken = tokenResponse.access_token;
                const response = await callAPI(`${GATEWAY}/auth/google`, "POST", {
                    google_token: googleAccessToken
                });

                if (response.ok && response.data) {
                    app.method.handleLoginSuccess(state, response.data);
                    showToast("success", "Thành công", "Đăng nhập bằng Google thành công!");

                    window.location.hash = "/forum";
                } else {
                    state.authError = response.data?.message || "Lỗi đăng nhập Google";
                    showToast("error", "Lỗi đăng nhập", "Đăng nhập bằng Google thất bại!");
                }
            } catch (err) {
                console.error(err);
                state.authError = "Lỗi kết nối";
                showToast("error", "Lỗi kết nối");
            }
        },

        // --- 4. HELPER: Xử lý sau khi login thành công ---
        handleLoginSuccess: async (state, data) => {
            // Lưu token
            const refreshToken = data.refresh_token || data.token;
            const accessToken = data.token;

            if (refreshToken) MiniCSR.cookies.set(AUTH_COOKIES_KEY, refreshToken);
            if (accessToken) {
                state.token = accessToken;
                // Nếu có file config AUTH_INFO toàn cục
                if (typeof AUTH_INFO !== 'undefined') AUTH_INFO.token = accessToken;
            }

            // Lấy thông tin User
            await app.method.fetchCurrentUser(state);
            
            // Đóng popup và set trạng thái
            state.isShowAuthPopup = false;
            state.isLoggedIn = true;
            state.authError = "";
        },

        fetchCurrentUser: async (state) => {
            if (!state.token) return;
            const response = await callAPI(`${GATEWAY}/auth/users/me`, "GET", null, {
                "Authorization": `Bearer ${state.token}`
            });

            if (response.ok && response.data) {
                const user = response.data.data || response.data;
                
                state.userFullname = user.fullname || user.username;
                state.userUsername = user.username;
                state.userAvatar = user.avatar_image_link || "https://ui-avatars.com/api/?name=" + state.userFullname;
                
                state.userRole = user.role; 
            }
        },
    },

    mounted: async (state) => {
        console.log("App Mounted");

        // 1. AUTO LOGIN CHECK COOKIE
        const savedToken = MiniCSR.cookies.get(AUTH_COOKIES_KEY);
        if (savedToken) {
            const response = await callAPI(`${GATEWAY}/auth/refresh`, "POST", { refresh_token: savedToken });
            
            if (response.ok && response.data) {
                state.token = response.data.token;
                state.isLoggedIn = true;
                if (typeof AUTH_INFO !== 'undefined') AUTH_INFO.token = state.token;
                
                app.method.fetchCurrentUser(state);
            } else {
                MiniCSR.cookies.remove(AUTH_COOKIES_KEY);
            }
        }

        // 2. INIT GOOGLE
        const initGoogle = () => {
            if (window.google) {
                googleTokenClient = google.accounts.oauth2.initTokenClient({
                    client_id: GOOGLE_CLIENT_ID,
                    scope: 'email profile openid',
                    callback: (response) => {
                        if (response.access_token) {
                            app.method.handleGoogleCallback(state, response);
                        }
                    },
                });
                console.log("Google Client Initialized");
            } else {
                setTimeout(initGoogle, 300);
            }
        };
        initGoogle();
    }
});