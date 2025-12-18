const routes = {
    "/": {
        template: "pages/forum.html",
        onEnter: params => {
            app.state.currentPage = "forum";

            if (app.state.isShowHeader !== undefined) app.state.isShowHeader = true;
        }
    },
    
    "/forum": {
        template: "pages/forum.html",
        onEnter: params => {
            app.state.currentPage = "forum";

            if (app.state.isShowHeader !== undefined) app.state.isShowHeader = true;
        }
    },

    "/forum/posts/:post_id": {
        template: "pages/post.html",
        onEnter: (params, query) => {
            app.state.currentPage = "forum";
            
            if (postApp.state) {
                postApp.state.postId = params.post_id;
            }
        }
    },

    "/assistant": {
        template: "pages/ai_assistant.html",
        onEnter: params => {
            app.state.currentPage = "assistant";
            app.state.isShowHeader = false;
        }
    },

    "/post-thread": {
        template: "pages/create_post.html",
        onEnter: params => {
            app.state.currentPage = "create_post";
            
            // Reset form khi vào trang đăng bài
            if(createPostApp.state) {
                 createPostApp.state.postTitle = "";
                 createPostApp.state.files = [];
                 createPostApp.state.newPostPreviews = [];
            }
        }
    },

    "/profile": {
        template: "pages/user_profile.html",
        onEnter: params => {
            app.state.currentPage = "profile"; 
            app.state.isShowHeader = true;
            
            profileApp.method.fetchProfile(profileApp.state);
        }
    },

    "/admin/users": {
        template: "pages/user_manager.html",
        onEnter: params => {
            if (app.state.userRole !== 'ADMIN') {
                console.warn("Unauthorized Access: Redirecting to forum");
                window.location.hash = "/forum";
                return;
            }

            app.state.currentPage = "user_manager";
            app.state.isShowHeader = true;

            if (typeof userManagerApp !== 'undefined') {
                userManagerApp.method.fetchUsers(userManagerApp.state, 1);
            }
        }
    },

    "/admin/rag": {
        template: "pages/rag_manager.html", 
        onEnter: params => {
            if (app.state.userRole !== 'ADMIN') {
                window.location.hash = "/forum";
                return;
            }

            app.state.currentPage = "rag_manager";
            app.state.isShowHeader = true;

            if (typeof ragManagerApp !== 'undefined') {
                ragManagerApp.method.fetchDocuments(ragManagerApp.state);
            }
        }
    }
}

app.mount("#root");

// 2. Khởi tạo Router
MiniCSR.createRouter(routes, "view", (params) => {
    window.scrollTo(0, 0);
    
    console.log("Navigated to:", app.state.currentPage);

    try {
        switch (app.state.currentPage) {
            case "forum":
                forumApp.mount("#forum");
                
                if (document.getElementById("post")) {
                    postApp.mount("#post");
                    
                    // Gọi hàm load dữ liệu chi tiết bài viết nếu cần
                    if (postApp.method.getAndRenderPost && params.post_id) {
                        postApp.method.getAndRenderPost(postApp.state, params.post_id);
                    }
                }
                break;

            case "assistant":
                aiApp.mount("#ai-assistant");
                break;

            case "create_post":
                createPostApp.mount("#create-post");
                break;
            
            case "profile":
                profileApp.mount("#user-profile-page");
                break;

            case "user_manager":
                userManagerApp.mount(".um_container");
                break;

            case "rag_manager":
                ragManagerApp.mount(".rm_container");
                break;
        }
    } catch (e) {
        console.warn("Lỗi mount sub-app:", e);
    }
});