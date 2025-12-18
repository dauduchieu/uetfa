const ragManagerApp = MiniCSR.createApp({
    data: {
        documents: [],
        isLoading: false,
        isEmpty: false,

        // Upload Modal
        isShowUploadModal: false,
        uploadFiles: [], 
        uploadFileList: [],
        isUploading: false,
        formError: "",

        // Delete Modal
        isShowDeleteModal: false,
        deleteId: null,
        deleteFileName: "",
        deleteError: ""
    },

    computed: {
        hasSelectedFiles: state => state.uploadFileList.length > 0,
        selectedFilesCount: state => state.uploadFileList.length,
        
        isNotUploading: state => !state.isUploading,
        
        // Helper formatting
        formattedDate: (state, item) => {
            if (!item || !item.created_at) return "-";
            return new Date(item.created_at).toLocaleString('vi-VN');
        }
    },

    method: {
        // --- 1. FETCH DOCUMENTS (GET) ---
        fetchDocuments: async (state) => {
            state.isLoading = true;
            state.isEmpty = false;
            
            try {
                const token = MiniCSR.cookies.get(AUTH_COOKIES_KEY);
                const response = await callAPI(`${GATEWAY}/rag/documents`, "GET", null, {
                    "Authorization": `Bearer ${token}`
                });

                if (response.ok && response.data) {
                    state.documents = response.data.documents || [];
                    state.isEmpty = state.documents.length === 0;
                } else {
                    console.error("Fetch Documents Failed");
                    showToast("error", "Lỗi", response.data?.message || "Không thể tải danh sách tài liệu");
                }
            } catch (err) {
                console.error(err);
                showToast("error", "Lỗi mạng", "Lỗi kết nối server");
            } finally {
                state.isLoading = false;
            }
        },

        // --- 2. UPLOAD ACTIONS (POST) ---
        openUploadModal: (state) => {
            state.isShowUploadModal = true;
            state.uploadFiles = [];
            state.uploadFileList = [];
            state.formError = "";
            state.isUploading = false;
            // Reset input
            const input = document.getElementById('ragFileInput');
            if (input) input.value = '';
        },

        closeUploadModal: (state) => {
            state.isShowUploadModal = false;
        },

        handleFileSelect: (state, e) => {
            const files = Array.from(e.target.files);
            if (files.length > 0) {
                state.uploadFiles = files;
                // Tạo data hiển thị
                state.uploadFileList = files.map(f => ({
                    name: f.name,
                    sizeStr: (f.size / 1024 / 1024).toFixed(2) + ' MB'
                }));
                state.formError = "";
            }
        },

        submitUpload: async (state) => {
            if (state.uploadFiles.length === 0) {
                state.formError = "Vui lòng chọn ít nhất 1 file.";
                return;
            }

            state.isUploading = true;
            state.formError = "";
            const token = MiniCSR.cookies.get(AUTH_COOKIES_KEY);

            try {
                const formData = new FormData();
                state.uploadFiles.forEach(file => {
                    formData.append("files", file); // Key 'files' theo đúng API
                });

                const res = await callAPI(`${GATEWAY}/rag/documents`, "POST", formData, {
                    "Authorization": `Bearer ${token}`
                });

                if (res.ok) {
                    showToast("success", "Thành công", `Đã tải lên ${res.data.documents?.length || 0} tài liệu.`);
                    state.isShowUploadModal = false;
                    ragManagerApp.method.fetchDocuments(state); // Reload list
                } else {
                    state.formError = res.data?.message || "Upload thất bại. Vui lòng thử lại.";
                }
            } catch (err) {
                console.error(err);
                state.formError = "Lỗi hệ thống khi upload.";
            } finally {
                state.isUploading = false;
            }
        },

        // --- 3. DELETE ACTIONS (DELETE) ---
        openDeleteModal: (state, e, item) => {
            state.deleteId = item.document_id;
            state.deleteFileName = item.file_name;
            state.deleteError = "";
            state.isShowDeleteModal = true;
        },

        closeDeleteModal: (state) => {
            state.isShowDeleteModal = false;
        },

        confirmDelete: async (state) => {
            if (!state.deleteId) return;
            const token = MiniCSR.cookies.get(AUTH_COOKIES_KEY);

            try {
                // API yêu cầu body: { "document_ids": ["id"] }
                const body = {
                    document_ids: [state.deleteId]
                };

                const res = await callAPI(`${GATEWAY}/rag/documents`, "DELETE", body, {
                    "Authorization": `Bearer ${token}`
                });

                if (res.ok) {
                    showToast("success", "Đã xóa", "Xóa tài liệu thành công.");
                    state.isShowDeleteModal = false;
                    // Xóa local để khỏi load lại
                    state.documents = state.documents.filter(d => d.document_id !== state.deleteId);
                    if (state.documents.length === 0) state.isEmpty = true;
                } else {
                    state.deleteError = res.data?.message || "Xóa thất bại.";
                }
            } catch (err) {
                console.error(err);
                state.deleteError = "Lỗi hệ thống.";
            }
        }
    }
});