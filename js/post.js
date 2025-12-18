const formatDateTime = (dateString) => {
    if (!dateString) return "Vừa xong";
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return ""; 
    return date.toLocaleString("vi-VN", {
        year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit"
    });
};

const postApp = MiniCSR.createApp({
    data: {
        post: {
            title: "Đang tải...",
            content: "",
            file_paths: [],
            user: { username: "", fullname: "", avatar_image_link: "" }
        },
        comments: [],
        replyId: null,  
        replyUsername: "",  
        replyContent: "",  
        isReply: false,
        inpComment: "",
        inpCommentFiles: [],
        inpFilePreviews: [],
        postId: null,
        commentCurrentPage: 1,
        commentTotalPage: 1,
        isShowGotoPopup: false,
        gotoInput: 1,

        // --- STATE CHO DELETE POPUP ---
        isShowDeletePopup: false,
        deleteType: "", // 'POST' hoặc 'COMMENT'
        deleteItem: null, // Lưu object cần xóa (comment item)
        deleteObjectText: "" // Text hiển thị trên popup ("bài viết" hoặc "bình luận")
    },
    computed: {
        isLoggedIn: state => AUTH_INFO.token !== "",
        getTitle: state => state.post.title,
        getContent: state => state.post.content, 
        getFiles: state => state.post.file_paths,
        getUserAvatarLink: state => {
            const u = state.post.user;
            if (u && u.avatar_image_link) return u.avatar_image_link;
            const name = u.fullname || u.username || "Author";
            return `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}`;
        },
        getUserFullname: state => state.post.user.fullname,
        getUsername: state => state.post.user.username,
        getFileName: (state, item) => {
            if (!item || typeof item !== 'string') return "Tệp đính kèm";
            try {
                let name = decodeURIComponent(item.split('/').pop().split('?')[0]);
                if (name.length > 20 && !name.includes('.')) return "Tệp đính kèm (" + name.substring(0, 8) + "...)";
                return name;
            } catch (e) { return "File đính kèm"; } 
        },
        isImageFile: (state, item) => {
            if (!item || typeof item !== 'string') return false;
            const url = item.toLowerCase();
            return IMG_EXTS.some(ext => url.split('?')[0].endsWith(ext)) || url.includes('/image/upload/');
        },
        isVideoFile: (state, item) => {
            if (!item || typeof item !== 'string') return false;
            const url = item.toLowerCase();
            return VIDEO_EXTS.some(ext => url.split('?')[0].endsWith(ext)) || url.includes('/video/upload/');
        },
        isOtherFile: (state, item) => {
            if (!item || typeof item !== 'string') return false;
            const url = item.toLowerCase();
            const isImg = IMG_EXTS.some(ext => url.split('?')[0].endsWith(ext)) || url.includes('/image/upload/');
            const isVid = VIDEO_EXTS.some(ext => url.split('?')[0].endsWith(ext)) || url.includes('/video/upload/');
            return !isImg && !isVid;
        },
        getSrc: (state, item) => item,

        // Comment Helpers
        isHasParent: (state, item) => !(!item.parent),
        getCommentUsername: (state, item) => item.user.username,
        getCommentParentUsername: (state, item) => item.parent.user.username,
        getCommentUserFullname: (state, item) => item.user.fullname,
        getCommentParentUserFullname: (state, item) => item.parent.user.fullname,
        getCommentUserAvatarLink: (state, item) => {
            const u = item.user;
            if (u && u.avatar_image_link) return u.avatar_image_link;
            const name = u.fullname || u.username || "User";
            return `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}`;
        },
        getCommentParentUserAvatarLink: (state, item) => item.user.avatar_image_link,
        getCommentContent: (state, item) => item.content,
        getParentCommentContent: (state, item) => item.parent.content || "[Đã xóa]",
        getCommentFiles: (state, item) => item.file_paths,
        getParentCommentFiles: (state, item) => item.parent.file_paths,

        getReplyUserAvatarLink: state => state.replyComment?.user.avatar_image_link,
        getReplyCommentUserFullname: state => state.replyComment?.user.fullname,
        getReplyCommentUsername: state => state.replyUsername,
        getReplyCommentContent: state => state.replyContent,
        getReplyCommentFiles: state => state.replyComment?.file_paths,

        getPostCreateTime: state => formatDateTime(state.post?.create_at),
        getCommentTime: (state, item) => formatDateTime(item.create_at),

        // --- PHÂN QUYỀN DELETE ---
        // 1. Check quyền xóa bài viết chính
        canDeleteMainPost: state => {
            const currentUser = app.state.userUsername; // Lấy từ Global App State
            const currentRole = app.state.userRole;
            if (!currentUser) return false;
            // Admin hoặc Chủ bài viết
            return (state.post.user.username === currentUser) || (currentRole === 'ADMIN');
        },

        // 2. Check quyền xóa Comment (dùng trong vòng lặp)
        canDeleteComment: (state, item) => {
            const currentUser = app.state.userUsername;
            const currentRole = app.state.userRole;
            if (!currentUser) return false;
            // Admin hoặc Chủ comment
            return (item.user.username === currentUser) || (currentRole === 'ADMIN');
        },

        paginationList: state => {
            const total = state.commentTotalPage;
            const current = state.commentCurrentPage;
            const delta = 2; 
            const range = [];
            const rangeWithDots = [];
            let l;
            range.push(1);
            if (total <= 1) return [{ val: 1, isDots: false, isActive: true }];
            for (let i = current - delta; i <= current + delta; i++) {
                if (i < total && i > 1) range.push(i);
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
        isDisablePrev: state => state.commentCurrentPage <= 1,
        isDisableNext: state => state.commentCurrentPage >= state.commentTotalPage,
        hasInpFiles: state => state.inpFilePreviews.length > 0,
    },
    method: {
        fetchComments: async (state, page) => {
            state.commentCurrentPage = page;
            state.isShowGotoPopup = false; 
            const response = await callAPI(`${GATEWAY}/forum/posts/${state.postId}/comments?page=${page}`);
            if (response.ok) {
                state.comments = response.data.comments;
                state.commentCurrentPage = response.data.meta.current_page;
                state.commentTotalPage = response.data.meta.total_pages;
                document.querySelector('.main-header')?.scrollIntoView({ behavior: 'smooth' });
            }
        },

        replyMainPost: (state, e) => {
            if(e) e.preventDefault();
            state.replyId = null;
            state.replyUsername = "";
            state.replyContent = "";
            state.isReply = false;
            postApp.method.scrollToEditor();
        },

        replyPost: (state, e, item) => {
            if(e) e.preventDefault();
            state.replyId = item.comment_id;
            state.replyUsername = item.user.username; 
            state.replyContent = item.content;
            state.isReply = true;
            postApp.method.scrollToEditor();
        },

        cancelReply: (state, e) => {
            if(e) e.preventDefault();
            state.replyId = null;
            state.replyUsername = "";
            state.replyContent = "";
            state.isReply = false;
        },

        scrollToEditor: () => {
            const editor = document.querySelector('.message-block:last-child');
            if (editor) {
                editor.scrollIntoView({ behavior: 'smooth', block: 'center' });
                setTimeout(() => editor.querySelector('textarea')?.focus(), 500);
            }
        },

        onInputFile: (state, e) => {
            const files = Array.from(e.target.files);
            state.inpCommentFiles = [...state.inpCommentFiles, ...files];
            const newPreviews = files.map(file => {
                const isImg = file.type.startsWith('image/');
                return {
                    name: file.name,
                    url: URL.createObjectURL(file),
                    isImage: isImg,
                    isOther: !isImg 
                };
            });
            state.inpFilePreviews = [...state.inpFilePreviews, ...newPreviews];
            e.target.value = '';
        },

        removeCommentFile: (state, e, item, index) => {
            if(e) e.preventDefault();
            state.inpCommentFiles.splice(index, 1);
            state.inpFilePreviews.splice(index, 1);
            state.inpCommentFiles = [...state.inpCommentFiles];
            state.inpFilePreviews = [...state.inpFilePreviews];
        },

        comment: async (state, e) => {
            if(e) e.preventDefault();
            if (!state.inpComment.trim() && state.inpCommentFiles.length === 0) {
                showToast("error", "Thiếu thông tin", "Vui lòng nhập nội dung hoặc đính kèm file!");
                return; 
            }
            const formData = new FormData();
            formData.append("content", state.inpComment);
            for (let i = 0; i < state.inpCommentFiles.length; i++) {
                formData.append("files", state.inpCommentFiles[i]);
            }
            if (state.isReply && state.replyId) {
                formData.append("parent_id", state.replyId);
            } 
            const token = MiniCSR.cookies.get(AUTH_COOKIES_KEY);
            showToast("info", "Đang xử lý", "Vui lòng chờ!");
            const response = await callAPI(`${GATEWAY}/forum/posts/${state.postId}/comments`, "POST", formData, {
                "Authorization": `Bearer ${token}`
            });
            if (response.ok) {
                showToast("success", "Thành công", "Bình luận đã được đăng!");
                state.comments = [...state.comments, response.data]; 
                state.inpComment = "";
                state.inpCommentFiles = [];
                state.inpFilePreviews = [];
                state.replyId = null;
                state.replyUsername = "";
                state.replyContent = "";
                state.isReply = false;
                const fileInput = document.querySelector('input[type="file"]');
                if(fileInput) fileInput.value = '';
                setTimeout(() => {
                     window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
                }, 100);
            } else {
                showToast("error", "Gửi thất bại", response.data?.message || "Không thể gửi bình luận");
            }
        },

        getAndRenderPost: async (state, postId) => {
            state.postId = postId
            const postRespnse = await callAPI(`${GATEWAY}/forum/posts/${postId}`)
        },

        backCommentPage: (state, e) => {
            if(e) e.preventDefault();
            if (state.commentCurrentPage > 1) {
                postApp.method.fetchComments(state, state.commentCurrentPage - 1);
            }
        },

        nextCommentPage: (state, e) => {
            if(e) e.preventDefault();
            if (state.commentCurrentPage < state.commentTotalPage) {
                postApp.method.fetchComments(state, state.commentCurrentPage + 1);
            }
        },

        clickPageNumber: (state, e, item) => {
            if(e) e.preventDefault();
            if (!item.isDots && item.val !== state.commentCurrentPage) {
                postApp.method.fetchComments(state, item.val);
            }
        },

        openGotoPopup: (state, e) => {
            if(e) e.preventDefault();
            state.gotoInput = state.commentCurrentPage;
            state.isShowGotoPopup = !state.isShowGotoPopup;
        },

        submitGotoPage: (state, e) => {
            if(e) e.preventDefault();
            let page = parseInt(state.gotoInput);
            if (isNaN(page)) page = 1;
            if (page < 1) page = 1;
            if (page > state.commentTotalPage) page = state.commentTotalPage;
            postApp.method.fetchComments(state, page);
        },

        // --- NEW: DELETE HANDLERS ---
        
        // 1. Yêu cầu xóa bài viết
        reqDeletePost: (state, e) => {
            if(e) e.preventDefault();
            state.deleteType = "POST";
            state.deleteItem = null;
            state.deleteObjectText = "bài viết";
            state.isShowDeletePopup = true;
        },

        // 2. Yêu cầu xóa bình luận
        reqDeleteComment: (state, e, item) => {
            if(e) e.preventDefault();
            state.deleteType = "COMMENT";
            state.deleteItem = item;
            state.deleteObjectText = "bình luận";
            state.isShowDeletePopup = true;
        },

        closeDeletePopup: (state, e) => {
            if(e) e.preventDefault();
            state.isShowDeletePopup = false;
        },

        // 3. Xác nhận xóa (Gọi API)
        confirmDelete: async (state, e) => {
            if(e) e.preventDefault();
            const token = MiniCSR.cookies.get(AUTH_COOKIES_KEY);
            state.isShowDeletePopup = false; // Đóng popup trước

            try {
                if (state.deleteType === "POST") {
                    // XÓA BÀI VIẾT
                    showToast("info", "Đang xóa", "Đang xóa bài viết...");
                    const res = await callAPI(
                        `${GATEWAY}/forum/posts/${state.postId}`, 
                        "DELETE", 
                        null, 
                        { "Authorization": `Bearer ${token}` }
                    );

                    if (res.ok) {
                        showToast("success", "Thành công", "Đã xóa bài viết.");
                        // Quay về trang chủ forum sau 1s
                        setTimeout(() => {
                            window.location.hash = "/forum";
                        }, 1000);
                    } else {
                        showToast("error", "Lỗi", res.data?.message || "Không thể xóa bài viết.");
                    }

                } else if (state.deleteType === "COMMENT") {
                    // XÓA BÌNH LUẬN
                    if (!state.deleteItem) return;
                    const commentId = state.deleteItem.comment_id;
                    
                    const res = await callAPI(
                        `${GATEWAY}/forum/posts/${state.postId}/comments/${commentId}`, 
                        "DELETE", 
                        null, 
                        { "Authorization": `Bearer ${token}` }
                    );

                    if (res.ok) {
                        showToast("success", "Thành công", "Đã xóa bình luận.");
                        
                        postApp.method.fetchComments(state, state.commentCurrentPage);
                    } else {
                        showToast("error", "Lỗi", res.data?.message || "Không thể xóa bình luận.");
                    }
                }
            } catch (err) {
                console.error(err);
                showToast("error", "Lỗi mạng", "Vui lòng thử lại sau.");
            }
        }
    },
    mounted: async (state) => {
        const postResponse = await callAPI(`${GATEWAY}/forum/posts/${state.postId}`)
        if (!postResponse.ok) return;
        state.post = postResponse.data;

        const commentResponse = await callAPI(`${GATEWAY}/forum/posts/${state.postId}/comments?page=1`)
        if (!commentResponse.ok) return;

        state.comments = commentResponse.data.comments;
        state.commentCurrentPage = commentResponse.data.meta.current_page;
        state.commentTotalPage = commentResponse.data.meta.total_pages;
    }
})