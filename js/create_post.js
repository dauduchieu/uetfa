const createPostApp = MiniCSR.createApp({
    data: {
        postTitle: "",
        contentHTML: "",
        files: [],
        filePreviews: [],
        isPosting: false,

        isShowNotify: false,
        notifyType: "",   
        notifyTitle: "",
        notifyMessage: ""
    },

    computed: {
        hasFiles: state => state.files.length > 0,

        isSuccessNotify: state => state.notifyType === 'success',
        isErrorNotify: state => state.notifyType === 'error'
    },

    method: {
        // --- 1. EDITOR TOOLBAR LOGIC ---
        // Các lệnh định dạng văn bản cơ bản
        execBold: (state, e) => { e.preventDefault(); document.execCommand('bold', false, null); },
        execItalic: (state, e) => { e.preventDefault(); document.execCommand('italic', false, null); },
        execUnderline: (state, e) => { e.preventDefault(); document.execCommand('underline', false, null); },
        
        // Danh sách & Xóa định dạng
        execListUL: (state, e) => { e.preventDefault(); document.execCommand('insertUnorderedList', false, null); },
        execListOL: (state, e) => { e.preventDefault(); document.execCommand('insertOrderedList', false, null); },
        execRemoveFormat: (state, e) => { e.preventDefault(); document.execCommand('removeFormat', false, null); },

        // --- 2. DATA BINDING ---
        // Đồng bộ nội dung từ Div Editor vào biến state
        syncContent: (state, e) => {
            state.contentHTML = e.target.innerHTML;
        },

        // Xử lý file upload từ toolbar
        handleEditorFiles: (state, e) => {
            const newFiles = Array.from(e.target.files);
            
            // Lưu file gốc để gửi lên server
            state.files = [...state.files, ...newFiles];
            
            // Tạo preview object
            const newPreviews = newFiles.map(file => {
                const isImg = file.type.startsWith('image/');
                return {
                    name: file.name,
                    url: URL.createObjectURL(file),
                    isImage: isImg,     
                    isOther: !isImg
                };
            });

            state.filePreviews = [...state.filePreviews, ...newPreviews]; 
            
            e.target.value = ''; 
        },

        cancelThread: (state, e) => {
            if(e) e.preventDefault();
            window.history.back(); // Quay lại trang trước
        },

        showNotify: (state, type, title, message) => {
            state.notifyType = type;
            state.notifyTitle = title;
            state.notifyMessage = message;
            state.isShowNotify = true;
        },

        closeNotify: (state, e) => {
            if(e) e.preventDefault();
            state.isShowNotify = false;

            if (state.notifyType === 'success') {
                // Reset form
                state.postTitle = "";
                state.contentHTML = "";
                state.files = [];
                state.filePreviews = [];
                const editor = document.getElementById('editor-content');
                if(editor) editor.innerHTML = "";

                // Chuyển hướng
                window.location.hash = "/forum";
            }
        },

        removeFile: (state, e, item, index) => {
            if(e) e.preventDefault();

            state.filePreviews.splice(index, 1);
            
            state.files.splice(index, 1);

            state.filePreviews = [...state.filePreviews];
            state.files = [...state.files];
        },

        // --- 3. SUBMIT ---
        submitThread: async (state, e) => {
            if(e) e.preventDefault();
            
            if (!state.postTitle.trim()) {
                showToast("error", "Thiếu thông tin", "Vui lòng nhập tiêu đề bài viết!");
                return;
            }
            
            const editorContent = document.getElementById('editor-content').innerHTML;
            if (!editorContent.trim() || editorContent === "<br>") {
                showToast("error", "Thiếu thông tin", "Vui lòng nhập nội dung bài viết!");
                return;
            }

            const token = MiniCSR.cookies.get(AUTH_COOKIES_KEY);
            if (!token) {
                showToast('error', 'Chưa đăng nhập', "Vui lòng đăng nhập để thực hiện chức năng này!");
                return;
            }

            state.isPosting = true;

            try {
                const formData = new FormData();
                formData.append("title", state.postTitle);
                formData.append("content", editorContent);
                state.files.forEach(file => formData.append("files", file));

                const response = await callAPI(`${GATEWAY}/forum/posts`, "POST", formData, {
                    "Authorization": `Bearer ${token}`
                });

                showToast("info", "Đang xử lý", "Vui lòng chờ!");
                
                if (response.ok) {
                    showToast("success", "Thành công", "Bài viết đã được đăng!");
                    window.location.hash = "/forum";
                } else {
                    const msg = response.data?.message || "Không thể đăng bài";
                    showToast('error', 'Lỗi', msg);
                }
            } catch (err) {
                console.error(err);
                showToast('error', 'Lỗi kết nối', "Không thể kết nối đến máy chủ.");
            } finally {
                state.isPosting = false;
            }
        }
    }
});