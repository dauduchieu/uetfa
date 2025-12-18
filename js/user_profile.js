// js/user_profile.js

const profileApp = MiniCSR.createApp({
    data: {
        // --- DATA USER ---
        currentEmail: "",
        currentRole: "",
        
        // --- FORM DATA ---
        updFullname: "",
        updUsername: "",
        updOldPass: "",
        updNewPass: "",
        updAvatarPreview: "https://ui-avatars.com/api/?name=User&background=random&color=fff",
        
        // --- FILE UPLOAD ---
        avatarFile: null,

        // --- STATE ---
        isUsernameFixed: true, // Mặc định khóa, sẽ check lại khi mount
        isUpdating: false,
        updateStatus: "", // 'success' | 'error' | ''
    },

    computed: {
        isError: state => state.updateStatus === 'error',
        isSuccess: state => state.updateStatus === 'success',
        isUsernameEditable: state => !state.isUsernameFixed
    },

    method: {
        // 1. Tải dữ liệu Profile từ Server
        fetchProfile: async (state) => {
            const token = MiniCSR.cookies.get(AUTH_COOKIES_KEY);
            if (!token) {
                window.location.hash = "/forum";
                return;
            }

            // Gọi API lấy thông tin user hiện tại
            const response = await callAPI(`${GATEWAY}/auth/users/me`, "GET", null, {
                "Authorization": `Bearer ${token}`
            });

            if (response.ok && response.data) {
                const user = response.data.data || response.data;
                
                // Fill dữ liệu vào form
                state.currentEmail = user.email || "";
                state.currentRole = user.role || "Member";
                state.updFullname = user.fullname || "";
                state.updUsername = user.username || "";
                state.updAvatarPreview = user.avatar_image_link || `https://ui-avatars.com/api/?name=${user.fullname}`;

                // --- LOGIC QUAN TRỌNG: CHECK USERNAME ---
                // Nếu backend trả về username có giá trị -> Khóa lại
                // Nếu null hoặc rỗng -> Mở ra cho nhập
                if (user.username && user.username.trim() !== "") {
                    state.isUsernameFixed = true;
                } else {
                    state.isUsernameFixed = false;
                }
            }
        },

        // 2. Xử lý khi chọn ảnh
        handleAvatarChange: (state, e) => {
            const file = e.target.files[0];
            if (file) {
                state.avatarFile = file;
                state.updAvatarPreview = URL.createObjectURL(file); // Tạo preview
            }
        },

        // 3. Gửi cập nhật lên Server
        updateProfile: async (state, e) => {
            if(e) e.preventDefault();
            
            if (!state.updFullname || state.updFullname.trim() === "") {
                showToast("error", "Thiếu thông tin", "Họ và tên không được để trống!");
                return;
            }
        
            state.isUpdating = true;
            state.updateStatus = ""; 
        
            const token = MiniCSR.cookies.get(AUTH_COOKIES_KEY);
        
            // 2. Chuẩn bị FormData
            const formData = new FormData();
            formData.append("fullname", state.updFullname);
            
            // Chỉ gửi username nếu nó chưa bị khóa (người dùng mới đặt)
            if (!state.isUsernameFixed && state.updUsername) {
                formData.append("username", state.updUsername);
            }
        
            if (state.updNewPass) {
                formData.append("old_password", state.updOldPass);
                formData.append("new_password", state.updNewPass);
            }
        
            if (state.avatarFile) {
                formData.append("avatar", state.avatarFile);
            }
        
            try {
                showToast("info", "Đang xử lý", "Hệ thống đang xử lý...");

                const response = await callAPI(`${GATEWAY}/auth/users/me`, "PUT", formData, {
                    "Authorization": `Bearer ${token}`
                });

                if (response.ok) {
                    showToast("success", "Thành công", "Hồ sơ đã được cập nhật!");
        
                    state.updateStatus = 'success';
                    
                    state.updOldPass = "";
                    state.updNewPass = "";
                    state.avatarFile = null;
        
                    if (state.updUsername) state.isUsernameFixed = true;
        
                    if (typeof app !== 'undefined' && app.state) {
                            app.method.fetchCurrentUser(app.state);
                    }
        
                } else {
                    state.updateStatus = 'error';
                    const msg = response.data?.message;
                    
                    let displayMsg = "Cập nhật thất bại.";
                    if (msg === "Username already exists") displayMsg = "Tên đăng nhập này đã có người dùng.";
                    else if (msg && msg.includes("password")) displayMsg = "Mật khẩu cũ không đúng hoặc mật khẩu mới không hợp lệ.";
                    else displayMsg = msg || "Lỗi không xác định.";
        
                    showToast("error", "Lỗi cập nhật", displayMsg); 
                }
        
            } catch (err) {
                console.error(err);
                state.updateStatus = 'error';
                showToast("error", "Lỗi mạng", "Không thể kết nối đến máy chủ.");
            } finally {
                state.isUpdating = false;
            }
        },

        cancelUpdate: (state, e) => {
            if(e) e.preventDefault();
            window.history.back();
        }
    }
});