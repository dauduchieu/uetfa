const aiApp = MiniCSR.createApp({
    data: {
        isSidebarCollapsed: false,
        inputMessage: "",
        isAiTyping: false,
        
        chatHistory: [], 
        messages: [],  
        currentChatId: null,

        // File handling
        inputFiles: [],
        inputFilePreviews: [], // Array chứa: { name, url, isImage, isOther }

        isShowDeleteModal: false,
        chatIdToDelete: null,
    },

    computed: {
        isUser: (state, item) => item.created_by && item.created_by.toUpperCase() === 'USER',
        isAI: (state, item) => item.created_by && item.created_by.toUpperCase() === 'ASSISTANT',
        isEmptyChat: state => (!state.messages || state.messages.length === 0) && !state.isAiTyping,
        
        // Check có file ở input không để hiện vùng preview
        hasInputFiles: state => state.inputFilePreviews.length > 0,
        
        currentUserAvatar: (state) => {
            if (typeof app !== 'undefined' && app.state && app.state.userAvatar) {
                return app.state.userAvatar;
            }
            return "https://ui-avatars.com/api/?name=User&background=random";
        },

        // --- XỬ LÝ FILE TRONG TIN NHẮN ---
        // 1. Lọc lấy danh sách Ảnh để hiển thị to
        msgImages: (state, item) => {
            if (!item.file_paths || item.file_paths.length === 0) return [];
            return item.file_paths
                .filter(url => {
                    const cleanUrl = url.toLowerCase().split('?')[0];
                    return IMG_EXTS.some(ext => cleanUrl.endsWith(ext));
                })
                .map(url => ({ url: url }));
        },

        // 2. Lọc lấy danh sách File còn lại (PDF, Docx...) để hiện link
        msgFiles: (state, item) => {
            if (!item.file_paths || item.file_paths.length === 0) return [];
            return item.file_paths
                .filter(url => {
                    const cleanUrl = url.toLowerCase().split('?')[0];
                    return !IMG_EXTS.some(ext => cleanUrl.endsWith(ext));
                })
                .map(url => ({
                    url: url,
                    name: decodeURIComponent(url.split('/').pop().split('?')[0]) || "File đính kèm"
                }));
        },

        // 3. Kiểm tra xem tin nhắn có file/ảnh không để ẩn hiện UI
        hasMsgContent: (state, item) => {
            const hasText = item.content && item.content.trim() !== "";
            const hasFile = item.file_paths && item.file_paths.length > 0;
            return hasText || hasFile;
        }
    },

    method: {
        toggleSidebar: (state) => { state.isSidebarCollapsed = !state.isSidebarCollapsed; },

        forceRenderHTML: () => {
            setTimeout(() => {
                const elements = document.querySelectorAll('.msg-render');
                elements.forEach(el => {
                    const rawHtml = el.getAttribute('data-html');
                    if (rawHtml && el.innerHTML !== rawHtml) el.innerHTML = rawHtml;
                });
                aiApp.method.scrollToBottom();
            }, 50);
        },

        scrollToBottom: () => {
            const container = document.getElementById('chatContainer');
            if (container) container.scrollTop = container.scrollHeight;
        },

        fetchChatHistory: async (state) => {
            const token = MiniCSR.cookies.get(AUTH_COOKIES_KEY);
            const response = await callAPI(`${GATEWAY}/assistant/chats?limit=20`, "GET", null, { "Authorization": `Bearer ${token}` });
            if (response.ok && response.data) {
                state.chatHistory = response.data.chats.map(chat => ({ ...chat, isActive: chat.chat_id === state.currentChatId }));
            }
        },

        selectChat: async (state, e, item) => {
            if (e) e.preventDefault();
            if (state.currentChatId === item.chat_id) return;
            state.currentChatId = item.chat_id;
            state.chatHistory.forEach(c => c.isActive = (c.chat_id === item.chat_id));
            await aiApp.method.loadChatMessages(state, item.chat_id);
            if (window.innerWidth < 768) state.isSidebarCollapsed = true;
        },

        loadChatMessages: async (state, chatId) => {
            state.messages = []; 
            state.isAiTyping = true;
            const token = MiniCSR.cookies.get(AUTH_COOKIES_KEY);
            const response = await callAPI(`${GATEWAY}/assistant/chats/${chatId}/messages?limit=50`, "GET", null, { "Authorization": `Bearer ${token}` });
            state.isAiTyping = false;
            if (response.ok && response.data) {
                const rawMessages = response.data.messages.reverse();
                state.messages = rawMessages.map(msg => ({ ...msg, content: msg.text || msg.content }));
                aiApp.method.forceRenderHTML();
            }
        },

        startNewChat: (state) => {
            state.currentChatId = null;
            state.messages = [];
            state.inputMessage = "";
            state.inputFiles = [];
            state.inputFilePreviews = [];
            state.chatHistory.forEach(h => h.isActive = false);
            if (window.innerWidth < 768) state.isSidebarCollapsed = true;
        },

        // --- XỬ LÝ UPLOAD FILE (Giống Post.js) ---
        triggerFileInput: () => { document.getElementById('aiFileInput').click(); },

        handleFileSelect: (state, e) => {
            const files = Array.from(e.target.files);
            if (files.length === 0) return;

            // Thêm vào danh sách file gốc để gửi
            state.inputFiles = [...state.inputFiles, ...files];

            // Tạo preview
            const newPreviews = files.map(file => {
                const isImg = file.type.startsWith('image/');
                return {
                    name: file.name,
                    url: URL.createObjectURL(file), // Blob URL để preview ngay
                    isImage: isImg,
                    isOther: !isImg
                };
            });
            state.inputFilePreviews = [...state.inputFilePreviews, ...newPreviews];
            e.target.value = ''; // Reset input
        },

        removeInputFile: (state, e, item, index) => {
            if(e) e.preventDefault();
            state.inputFiles.splice(index, 1);
            state.inputFilePreviews.splice(index, 1);
            state.inputFiles = [...state.inputFiles];
            state.inputFilePreviews = [...state.inputFilePreviews];
        },

        // --- GỬI TIN NHẮN ---
        handleInputKey: (state, e) => { if (e.key === 'Enter') aiApp.method.sendMessage(state); },

        sendMessage: async (state) => {
            const text = state.inputMessage.trim();
            if (!text && state.inputFiles.length === 0) return;

            // 1. Optimistic UI: Hiện tin nhắn User ngay lập tức (bao gồm cả ảnh blob)
            const tempUserMsg = {
                created_by: "USER",
                content: text.replace(/\n/g, "<br>"),
                file_paths: state.inputFilePreviews.map(f => f.url) // Dùng Blob URL để hiện ảnh ngay
            };
            state.messages = [...state.messages, tempUserMsg];
            aiApp.method.forceRenderHTML();
            
            // Backup data để gửi
            const contentToSend = state.inputMessage;
            const filesToSend = [...state.inputFiles];
            
            // Reset Input
            state.inputMessage = "";
            state.inputFiles = [];
            state.inputFilePreviews = [];
            
            state.isAiTyping = true; 

            const token = MiniCSR.cookies.get(AUTH_COOKIES_KEY);
            let response;

            try {
                const formData = new FormData();
                formData.append("text", contentToSend);
                filesToSend.forEach(file => formData.append("files", file));

                if (state.currentChatId) {
                    response = await callAPI(`${GATEWAY}/assistant/chats/${state.currentChatId}/messages`, "POST", formData, { "Authorization": `Bearer ${token}` });
                } else {
                    response = await callAPI(`${GATEWAY}/assistant/chats`, "POST", formData, { "Authorization": `Bearer ${token}` });
                }

                state.isAiTyping = false;

                if (response.ok && response.data) {
                    const data = response.data;
                    if (!state.currentChatId) {
                        state.currentChatId = data.chat_id;
                        aiApp.method.fetchChatHistory(state);
                    }
                    // Xóa tin temp, thay bằng tin thật từ server
                    state.messages.pop(); 
                    const userMsg = { ...data.user_message, content: data.user_message.text };
                    const aiMsg = { ...data.assistant_message, content: data.assistant_message.text };
                    state.messages = [...state.messages, userMsg, aiMsg];
                    aiApp.method.forceRenderHTML();
                } else {
                    state.messages.push({ created_by: "ASSISTANT", content: `<span style="color:red">Lỗi: ${response.data?.message || "Error"}</span>` });
                    aiApp.method.forceRenderHTML();
                }
            } catch (err) {
                console.error(err);
                state.isAiTyping = false;
            }
        },

        // --- DELETE CHAT LOGIC ---
        openDeleteModal: (state, e, item) => {
            if (e) { e.preventDefault(); e.stopPropagation(); }
            state.chatIdToDelete = item.chat_id;
            state.isShowDeleteModal = true;
        },
        closeDeleteModal: (state) => { state.isShowDeleteModal = false; state.chatIdToDelete = null; },
        confirmDeleteChat: async (state) => {
            if (!state.chatIdToDelete) return;
            const id = state.chatIdToDelete;
            state.isShowDeleteModal = false;
            const token = MiniCSR.cookies.get(AUTH_COOKIES_KEY);
            const res = await callAPI(`${GATEWAY}/assistant/chats/${id}`, "DELETE", null, { "Authorization": `Bearer ${token}` });
            if (res.ok) {
                state.chatHistory = state.chatHistory.filter(c => c.chat_id !== id);
                if (state.currentChatId === id) aiApp.method.startNewChat(state);
                showToast("success", "Thành công", "Đã xóa cuộc trò chuyện.");
            }
        }
    },
    
    mounted: (state) => {
        aiApp.method.fetchChatHistory(state);
    }
});