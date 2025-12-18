const forumApp = MiniCSR.createApp({
    data: {
        // Trạng thái Popup
        isShowCreatePostPopup: false,
        
        // Form models cho Popup (Thêm vào để tránh lỗi undefine khi bind)
        newPostTitle: "",
        newPostContent: "",
        newPostFiles: [],
        newPostPreviews: [],
        postError: "",
        isPosting: false,

        lastestTotalPage: 10,
        lastestCurrentPage: 1,
        
        isShowGotoPopup: false,
        gotoInput: 1,

        searchQuery: "",
    },

    computed: {
        getUserAvt: (state, item) => {
            if (item.user && item.user.avatar_image_link) {
                return item.user.avatar_image_link;
            }
            
            const name = item.user.fullname || item.user.username || "User";
            return `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}`;
        },
        getUserFullname: (state, item) => item.user.fullname || item.user.username,
        getPostLink: (state, item) => `#/forum/posts/${item.post_id}`,
        getCreateTime: (state, item) => {
            const date = new Date(item.create_at);
            return date.toLocaleString("vi-VN", {
                year: "numeric",
                month: "2-digit",
                day: "2-digit",
                hour: "2-digit",
                minute: "2-digit"
            });
        },

        // Label cho nút post
        postBtnLabel: state => state.isPosting ? "Đang đăng..." : "Đăng bài",
        
        // Computed dùng bên trong vòng lặp preview
        // Note: Cần dùng bản MiniCSR mới (recursive fix) để chạy ổn định
        isImage: (state, item) => item.type === 'image',
        isVideo: (state, item) => item.type === 'video',

        // Pagination list
        paginationList: state => {
            const total = state.lastestTotalPage;
            const current = state.lastestCurrentPage;
            const delta = 2;
            const range = [];
            const rangeWithDots = [];
            let l;

            range.push(1);

            if (total <= 1) return [{ val: 1, isDots: false, isActive: true }];

            for (let i = current - delta; i <= current + delta; i++) {
                if (i < total && i > 1) {
                    range.push(i);
                }
            }
            range.push(total);

            for (let i of range) {
                if (l) {
                    if (i - l === 2) {
                        rangeWithDots.push({ val: l + 1, isDots: false, isActive: (l + 1) === current });
                    } else if (i - l !== 1) {
                        rangeWithDots.push({ val: '...', isDots: true, isActive: false });
                    }
                }
                rangeWithDots.push({ val: i, isDots: false, isActive: i === current });
                l = i;
            }

            return rangeWithDots;
        },
        
        isDisablePrev: state => state.lastestCurrentPage <= 1,
        isDisableNext: state => state.lastestCurrentPage >= state.lastestTotalPage
    },
    method: {
        // --- NAVIGATION ---
        backPage: (state, e) => {
            if(e) e.preventDefault();
            if (state.lastestCurrentPage > 1) {
                forumApp.method.fetchPosts(state, state.lastestCurrentPage - 1);
            }
        },

        nextPage: (state, e) => {
            if(e) e.preventDefault();
            if (state.lastestCurrentPage < state.lastestTotalPage) {
                forumApp.method.fetchPosts(state, state.lastestCurrentPage + 1);
            }
        },

        // Helper fetch bài viết để tái sử dụng
        fetchPosts: async (state, page) => {
            state.lastestCurrentPage = page;
            state.isShowGotoPopup = false;

            console.log("Fetching page:", page);
            
            const response = await callAPI(`${GATEWAY}/forum/posts?page=${page}&sort=time`, "GET");
            if (response.ok && response.data) {
                state.lastests = response.data.posts;
                state.lastestCurrentPage = response.data.meta.current_page;
                state.lastestTotalPage = response.data.meta.total_pages;
                
                document.querySelector('.main-header')?.scrollIntoView({ behavior: 'smooth' });
            }
        },

        clickPageNumber: (state, e, item) => {
            if(e) e.preventDefault();
            if (!item.isDots && item.val !== state.lastestCurrentPage) {
                forumApp.method.fetchPosts(state, item.val);
            }
        },

        // Khi click vào dấu ...
        openGotoPopup: (state, e) => {
            if(e) e.preventDefault();
            // Reset input về trang hiện tại
            state.gotoInput = state.lastestCurrentPage;
            // Toggle popup
            state.isShowGotoPopup = !state.isShowGotoPopup;
        },
        
        closeGotoPopup: (state, e) => {
            
        },

        // Nút GO trong popup
        submitGotoPage: (state, e) => {
            if(e) e.preventDefault();
            let page = parseInt(state.gotoInput);
            
            if (isNaN(page)) page = 1;
            if (page < 1) page = 1;
            if (page > state.lastestTotalPage) page = state.lastestTotalPage;

            forumApp.method.fetchPosts(state, page);
        },

        handleSearch: async (state, e) => {
            if (e.key === 'Enter') {
                const response = await callAPI(`${GATEWAY}/forum/posts?search=${state.searchQuery}`, "GET")
                
                if (response.ok && response.data) {
                    state.lastests = response.data.posts;
                    state.lastestCurrentPage = response.data.meta.current_page;
                    state.lastestTotalPage = response.data.meta.total_pages;
                    
                    document.querySelector('.main-header')?.scrollIntoView({ behavior: 'smooth' });
                }
            }
        },

        checkLoginAndPost: (state, e) => {
            if (e) e.preventDefault();

            if (app.state.isLoggedIn) {
                window.location.hash = "/post-thread";
            } else {
                app.method.openLogin(app.state);
            }
        },

        // --- POPUP LOGIC ---
        showCreatePostPopup: (state, e) => {
             if(e) e.preventDefault();
             forumApp.method.openCreatePost(state);
        },
        
        openCreatePost: (state) => {
            state.newPostTitle = "";
            state.newPostContent = "";
            state.newPostFiles = [];
            state.newPostPreviews = [];
            state.postError = "";
            state.isPosting = false;
            state.isShowCreatePostPopup = true;
        },

        closeCreatePost: (state, e) => {
            if (e && e.target !== e.currentTarget) return;
            state.isShowCreatePostPopup = false;
        },

        // --- FILE HANDLING ---
        handlePostFileSelect: (state, e) => {
            const files = Array.from(e.target.files);
            if (!files.length) return;
            if (state.newPostFiles.length + files.length > 5) {
                alert("Tối đa 5 file thôi bạn ơi!");
                return;
            }

            files.forEach(file => {
                state.newPostFiles.push(file);
                state.newPostPreviews.push({
                    url: URL.createObjectURL(file),
                    type: file.type.startsWith('image/') ? 'image' : 'video',
                    name: file.name
                });
            });
            
            // Trigger reactivity (Proxy array trap)
            state.newPostPreviews = [...state.newPostPreviews];
            e.target.value = ''; // Reset input
        },

        removePostFile: (state, e, item, index) => {
            if (e) e.preventDefault();
            state.newPostPreviews.splice(index, 1);
            state.newPostFiles.splice(index, 1);
            state.newPostPreviews = [...state.newPostPreviews];
        },

        // --- SUBMIT LOGIC (Đã sửa lỗi) ---
        submitPost: async (state, e) => {
            if (e) e.preventDefault();

            // 1. Chặn click đúp
            if (state.isPosting) return;

            // 2. Validate input
            if (!state.newPostTitle.trim() || !state.newPostContent.trim()) {
                state.postError = "Tiêu đề và nội dung không được để trống!";
                return;
            }

            // 3. Lấy Token an toàn từ Cookie
            const token = MiniCSR.cookies.get(AUTH_COOKIES_KEY);
            if (!token) {
                state.postError = "Bạn chưa đăng nhập!";
                return;
            }

            state.isPosting = true;
            state.postError = "";

            try {
                const formData = new FormData();
                formData.append("title", state.newPostTitle);
                formData.append("content", state.newPostContent);
                state.newPostFiles.forEach(file => formData.append("files", file));

                // 4. Gọi API (Lưu ý: Không gửi Header Content-Type để browser tự set Boundary)
                const response = await callAPI(`${GATEWAY}/forum/posts`, "POST", formData, {
                    "Authorization": `Bearer ${token}`
                    // KHÔNG ĐƯỢC THÊM "Content-Type": "application/json"
                });

                if (response.ok) {
                    alert("Đăng bài thành công!");
                    state.isShowCreatePostPopup = false;
                    // Load lại danh sách bài viết trang 1
                    forumApp.method.fetchPosts(state, 1);
                } else {
                    if (response.status === 401) state.postError = "Hết phiên đăng nhập.";
                    else if (response.status === 413) state.postError = "File quá nặng.";
                    else state.postError = response.data?.message || "Lỗi server.";
                }
            } catch (err) {
                console.error(err);
                state.postError = "Lỗi kết nối mạng.";
            } finally {
                state.isPosting = false;
            }
        }
    },

    mounted: async state => {
        console.log("Forum app mounted")

        const response = await callAPI(`${GATEWAY}/forum/posts?page=1&sort=time`, "GET")

        if (response.ok) {
            state.lastests = response.data.posts
            state.lastestCurrentPage = response.data.meta.current_page
            state.lastestTotalPage = response.data.meta.total_pages
        }

        const trendingResponse = await callAPI(`${GATEWAY}/forum/posts?page=1&sort=trend`, "GET")

        if (trendingResponse.ok && trendingResponse.data.posts) {
            state.trendings = trendingResponse.data.posts.slice(0, 5)
        }

    }
})

