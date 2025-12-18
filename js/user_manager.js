const userManagerApp = MiniCSR.createApp({
    data: {
        users: [],
        isLoading: false,
        isEmpty: false,
        
        // Filter & Pagination State
        searchQuery: "",
        filterRole: "ALL",
        currentPage: 1,
        totalItems: 0,
        limit: 10,
        
        // Modal State
        isShowModal: false,
        modalMode: "CREATE", // 'CREATE' or 'EDIT'
        formError: "",
        
        // Form Data
        formId: "",
        formUsername: "",
        formFullname: "",
        formEmail: "",
        formRole: "MEMBER",
        formPassword: "",
        formIsBanned: false,
        formAvatarPreview: "https://ui-avatars.com/api/?background=random&name=User",
        formAvatarFile: null // Lưu file object khi upload
    },

    computed: {
        totalPages: state => Math.ceil(state.totalItems / state.limit) || 1,
        isFirstPage: state => state.currentPage <= 1,
        isLastPage: state => state.currentPage >= (Math.ceil(state.totalItems / state.limit) || 1),
        
        isCreateMode: state => state.modalMode === "CREATE",
        isEditMode: state => state.modalMode === "EDIT",

        // Helper cho row data
        isAdminRole: (state, item) => item && item.role === 'ADMIN',
        isUserRole: (state, item) => item && item.role === 'MEMBER',
        isBanned: (state, item) => item && item.is_banned,
        isActive: (state, item) => item && !item.is_banned,
        statusText: (state, item) => item ? (item.is_banned ? 'Đã khóa' : 'Hoạt động') : ''
    },

    method: {
        // --- API GET USERS ---
        fetchUsers: async (state, page = 1) => {
            state.isLoading = true;
            state.isEmpty = false;
            
            try {
                // Lấy filter hiện tại
                const filter = state.filterRole;
                const search = state.searchQuery;

                let url = `${GATEWAY}/auth/users?page=${page}`;
                if (filter && filter !== 'ALL') url += `&filter=${filter}`;
                if (search) url += `&search=${encodeURIComponent(search)}`;

                const token = MiniCSR.cookies.get(AUTH_COOKIES_KEY);

                console.log(url)
                const response = await callAPI(url, "GET", null, {
                    "Authorization": `Bearer ${token}`
                });

                if (response.ok && response.data) {
                    state.users = response.data.users || [];
                    
                    const meta = response.data.meta;
                    state.currentPage = meta.current_page;
                    state.totalItems = meta.total_items;
                    state.isEmpty = state.users.length === 0;
                } else {
                    console.error("Fetch Users Failed");
                }
            } catch (err) {
                console.error(err);
                if(typeof showToast !== 'undefined') showToast("error", "Lỗi mạng", "Không thể tải danh sách người dùng");
            } finally {
                state.isLoading = false;
            }
        },

        handleSearch: (state, e) => {
            if (e.key === 'Enter') {
                userManagerApp.method.fetchUsers(state, 1);
            }
        },

        handleFilterChange: (state, e) => {
            userManagerApp.method.fetchUsers(state, 1);
        },

        prevPage: (state) => {
            if (state.currentPage > 1) userManagerApp.method.fetchUsers(state, state.currentPage - 1);
        },
        
        nextPage: (state) => {
            const maxPage = Math.ceil(state.totalItems / state.limit);
            if (state.currentPage < maxPage) userManagerApp.method.fetchUsers(state, state.currentPage + 1);
        },

        // --- MODAL & FORM HANDLING ---
        openCreateModal: (state) => {
            state.modalMode = "CREATE";
            state.formError = "";
            
            // Reset form
            state.formUsername = "";
            state.formFullname = "";
            state.formEmail = "";
            state.formRole = "MEMBER";
            state.formPassword = "";
            state.formIsBanned = false;
            state.formAvatarPreview = "https://ui-avatars.com/api/?background=random&name=User";
            state.formAvatarFile = null;

            const fileInput = document.getElementById('avatarInput');
            if(fileInput) fileInput.value = "";

            state.isShowModal = true;
        },

        openEditModal: async (state, e, item) => {
            state.modalMode = "EDIT";
            state.formError = "";
            const userId = item.user_id || item.id;
            
            try {
                const res = await callAPI(`${GATEWAY}/auth/users/${userId}`, "GET", null, {
                     "Authorization": `Bearer ${app.state.token}`
                });
                
                if (res.ok && res.data) {
                    const user = res.data;
                    state.formId = user.user_id || user.id;
                    state.formUsername = user.username;
                    state.formFullname = user.fullname;
                    state.formEmail = user.email;
                    state.formRole = user.role;
                    state.formIsBanned = user.is_banned;
                    state.formAvatarPreview = user.avatar_image_link || "https://ui-avatars.com/api/?background=random&name=" + user.fullname;
                    state.formAvatarFile = null;

                    const checkbox = document.getElementById('banCheckbox');
                    if(checkbox) checkbox.checked = user.is_banned;
                    
                    const fileInput = document.getElementById('avatarInput');
                    if(fileInput) fileInput.value = "";

                    state.isShowModal = true;
                } else {
                    showToast("error", "Lỗi", "Không thể lấy thông tin chi tiết user");
                }
            } catch(err) {
                console.error(err);
                showToast("error", "Lỗi", "Lỗi kết nối khi lấy thông tin user");
            }
        },

        closeModal: (state) => {
            state.isShowModal = false;
        },

        handleFileSelect: (state, e) => {
            const file = e.target.files[0];
            if (file) {
                if (file.size > 2 * 1024 * 1024) {
                    state.formError = "Ảnh quá lớn. Vui lòng chọn ảnh < 2MB";
                    return;
                }
                state.formAvatarFile = file;
                state.formAvatarPreview = URL.createObjectURL(file); 
            }
        },

        toggleBanStatus: (state, e) => {
            state.formIsBanned = e.target.checked;
        },

        submitForm: async (state) => {
            state.formError = "";
            const token = app.state.token;

            const getVietnameseError = (msg) => {
                if (!msg) return "Đã có lỗi xảy ra.";
                if (msg.includes("Only Admin can")) return "Bạn không có quyền thực hiện thao tác này (Cần quyền Admin).";
                if (msg.includes("Username or Email already exists")) return "Tên đăng nhập hoặc Email đã tồn tại.";
                if (msg.includes("User not found")) return "Không tìm thấy người dùng này.";
                if (msg.includes("You cannot ban another Admin")) return "Không thể khóa tài khoản của Admin khác.";
                if (msg.includes("You cannot ban yourself")) return "Bạn không thể tự khóa tài khoản của chính mình.";
                if (msg.includes("User is already banned")) return "Tài khoản này đã bị khóa trước đó.";
                if (msg.includes("Failed to upload avatar")) return "Lỗi khi tải ảnh đại diện lên.";
                if (msg.includes("Missing required fields")) return "Vui lòng điền đầy đủ thông tin bắt buộc.";
                return msg;
            };

            if (!state.formUsername || !state.formEmail || !state.formFullname) {
                state.formError = "Vui lòng điền đầy đủ thông tin bắt buộc.";
                return;
            }

            try {
                // --- CREATE USER ---
                if (state.modalMode === "CREATE") {
                    
                    if (!state.formPassword) {
                        state.formError = "Vui lòng nhập mật khẩu cho người dùng mới.";
                        return;
                    }

                    const body = {
                        username: state.formUsername,
                        email: state.formEmail,
                        password: state.formPassword,
                        fullname: state.formFullname,
                        role: state.formRole
                    };

                    const res = await callAPI(`${GATEWAY}/auth/users`, "POST", body, {
                        "Authorization": `Bearer ${token}`
                    });

                    if (res.ok) {
                        showToast("success", "Thành công", `Đã tạo user ${res.data.username}`);
                        state.isShowModal = false;
                        userManagerApp.method.fetchUsers(state, 1); 
                    } else {
                        state.formError = getVietnameseError(res.data?.message || "Tạo thất bại.");
                    }

                } else {
                    if (!state.formId) {
                         state.formError = "Lỗi hệ thống: Không tìm thấy ID người dùng.";
                         return;
                    }

                    const formData = new FormData();
                    formData.append("username", state.formUsername);
                    formData.append("email", state.formEmail);
                    formData.append("fullname", state.formFullname);
                    formData.append("role", state.formRole);
                    formData.append("is_banned", String(state.formIsBanned));
                    
                    if (state.formAvatarFile) {
                        formData.append("avatar", state.formAvatarFile); 
                    } else {
                        if (state.formAvatarPreview && state.formAvatarPreview.startsWith("http")) {
                            formData.append("avatar_image_link", state.formAvatarPreview);
                        }
                    }

                    showToast("info", "Đang xử lý", "Vui lòng chờ...");

                    const res = await callAPI(
                        `${GATEWAY}/auth/users/${state.formId}`, 
                        "PUT", 
                        formData, 
                        { "Authorization": `Bearer ${token}` }
                    );

                    if (res.ok) {
                        showToast("success", "Thành công", "Cập nhật thông tin thành công");
                        state.isShowModal = false;
                        userManagerApp.method.fetchUsers(state, state.currentPage); 
                    } else {
                        const msg = res.data?.message;
                        state.formError = getVietnameseError(msg) || `Cập nhật thất bại (Lỗi: ${res.status})`;
                    }
                }
            } catch (err) {
                console.error(err);
                state.formError = "Lỗi hệ thống. Vui lòng thử lại sau.";
            }
        }
    }
});