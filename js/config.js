
// Helper Call API
const callAPI = async (url, method = "GET", data = null, headers = {}) => {
    const options = {
        method,
        headers: {
            "Content-Type": "application/json",
            ...headers
        }
    };

    if (data instanceof FormData) {
        delete options.headers["Content-Type"];
        options.body = data;
    } else if (data) {
        options.body = JSON.stringify(data);
    }

    try {
        const rawResponse = await fetch(url, options);
        const result = await rawResponse.json().catch(() => null);
        return { status: rawResponse.status, ok: rawResponse.ok, data: result };
    } catch (err) {
        return { status: 500, ok: false, data: { message: "Lỗi kết nối Server" } };
    }
};

const IMG_EXTS = [".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".svg"];
const VIDEO_EXTS = [".mp4", ".mov", ".avi", ".webm", ".mkv"];

const AUTH_COOKIES_KEY = "UETFA-REFRESH-TOKEN"
const GATEWAY = "https://dauduchieu-dha-soa-gateway.hf.space"

const AUTH_INFO = {
    token: "",
    username: ""
}

const showToast = (type, title, message) => {
    if (app && app.state) {
        app.method.addToast(app.state, type, title, message);
    } else {
        console.error("App chưa khởi tạo");
    }
};