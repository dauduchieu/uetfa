const MiniCSR = {
    createApp({ data, method = {}, computed = {}, mounted }) {
        const listeners = {}
        const subcribe = (prop, callback) => { if (!listeners[prop]) listeners[prop] = []; listeners[prop].push(callback) }
        const notify = (prop, value) => { if (listeners[prop]) listeners[prop].forEach(cb => cb(value)); recalcComputed() }
        
        const recalcComputed = () => {
            for (const [key, func] of Object.entries(computed)) {
                try {
                    // Computed không tham số -> Global Computed
                    if (func.length > 1) continue; 
                    const newValue = func(state);
                    // Nếu giá trị computed thay đổi, cập nhật vào data (ảo) và báo cho listener
                    if (data[key] !== newValue) { 
                        // Lưu ý: Không gán trực tiếp state[key] để tránh loop, chỉ update listener
                        // Tuy nhiên để đơn giản trong MiniCSR, ta coi computed như read-only data
                        // Hack: Gán vào data gốc để lần sau check diff, và gọi listener
                        data[key] = newValue; 
                        if (listeners[key]) listeners[key].forEach(cb => cb(newValue));
                    }
                } catch (err) { console.error(err) }
            }
        }

        const state = new Proxy(data, {
            set: (target, prop, value) => { 
                if (target[prop] !== value) { 
                    target[prop] = value; 
                    notify(prop, value);
                } 
                return true; 
            },
            get: (target, prop) => {
                // Ưu tiên trả về data, nếu không có thì thử tính computed
                if (target[prop] !== undefined) return target[prop];
                if (computed[prop] && computed[prop].length <= 1) return computed[prop](state);
                return undefined;
            }
        })

        const mount = rootSelect => {
            const root = document.querySelector(rootSelect);
            if (!root) return;

            // --- HELPER 1: Bảo vệ Scope ---
            const isProtected = (el) => {
                const pageBoundary = el.closest('[data-page]');
                if (!pageBoundary) return false;
                if (pageBoundary === root) return false;
                return root.contains(pageBoundary);
            };

            // --- HELPER 2: Resolve Data (Core Logic) ---
            const resolveValue = (rawProp, scopeItem = null, scopeIndex = null) => {
                // 1. Local Scope (Trong vòng lặp)
                if (scopeItem) {
                    if (rawProp.startsWith('$')) { const r = rawProp.slice(1); if (state[r] !== undefined) return { v: state[r], s: 'g', p: r }; }
                    if (scopeItem[rawProp] !== undefined) return { v: scopeItem[rawProp], s: 'l', p: rawProp };
                    if (computed[rawProp]) try { return { v: computed[rawProp](state, scopeItem, scopeIndex), s: 'c', p: rawProp } } catch (e) { }
                }

                // 2. Global Scope (State hoặc Computed)
                // [FIX] Ưu tiên tìm trong Computed trước nếu không thấy trong State, hoặc ngược lại
                // Logic cũ bị thiếu check computed ở global
                if (computed[rawProp] && computed[rawProp].length <= 1) {
                     return { v: computed[rawProp](state), s: 'c', p: rawProp };
                }
                if (state[rawProp] !== undefined) {
                    return { v: state[rawProp], s: 'g', p: rawProp };
                }

                return { v: undefined, s: 'n', p: rawProp };
            };

            // --- CORE: HÀM RENDER ĐỆ QUY ---
            const _renderListRecursive = (container, template, dataArray, parentItem = null, parentIndex = null) => {
                container.innerHTML = "";
                if (!dataArray || !Array.isArray(dataArray)) return;

                dataArray.forEach((item, index) => {
                    const clone = template.cloneNode(true);

                    const bindLocalScope = (el) => {
                        // a. Text & Bind
                        const raw = el.getAttribute("data-bind") || el.getAttribute("data-text");
                        if (raw) {
                            const { v, s, p } = resolveValue(raw, item, index);
                            if (v !== undefined) {
                                el.textContent = v;
                                if (s === 'g' || s === 'c') subcribe(p, val => el.textContent = val);
                            }
                        }

                        // b. Attributes
                        Array.from(el.attributes).forEach(attr => {
                            if (attr.name.startsWith("data-bind:")) {
                                const n = attr.name.replace("data-bind:", "");
                                const { v, s, p } = resolveValue(attr.value, item, index);
                                if (v !== undefined) {
                                    el.setAttribute(n, v);
                                    if (s === 'g' || s === 'c') subcribe(p, val => el.setAttribute(n, val));
                                }
                            }
                            if (attr.name.startsWith("data-on:")) {
                                const n = attr.name.replace("data-on:", "");
                                el.addEventListener(n, e => method[attr.value] && method[attr.value](state, e, item, index));
                            }
                        });

                        // c. Class
                        const cls = el.getAttribute("data-class");
                        if (cls) {
                            const [c, prop] = cls.split(':');
                            const { v, s, p } = resolveValue(prop, item, index);
                            const updateClass = x => x ? el.classList.add(c) : el.classList.remove(c);
                            if (v !== undefined) {
                                updateClass(v);
                                if (s === 'g' || s === 'c') subcribe(p, updateClass);
                            }
                        }

                        // d. Show
                        if (el.hasAttribute('data-show')) {
                            const prop = el.getAttribute('data-show');
                            const { v, s, p } = resolveValue(prop, item, index);
                            const updateShow = x => el.style.display = x ? '' : 'none';
                            if (v !== undefined) {
                                updateShow(v);
                                if (s === 'g' || s === 'c') subcribe(p, updateShow);
                            }
                        }
                    };

                    bindLocalScope(clone);
                    clone.querySelectorAll("*").forEach(c => {
                        if (!c.closest('[data-for]')) bindLocalScope(c);
                    });

                    clone.querySelectorAll("[data-for]").forEach(innerContainer => {
                        const innerProp = innerContainer.getAttribute("data-for");
                        if (!innerContainer._template) {
                            if (innerContainer.firstElementChild) {
                                innerContainer._template = innerContainer.firstElementChild.cloneNode(true);
                                innerContainer.innerHTML = "";
                            } else return;
                        }
                        const { v: innerData } = resolveValue(innerProp, item, index);
                        _renderListRecursive(innerContainer, innerContainer._template, innerData, item, index);
                    });
                    container.appendChild(clone);
                });
            };

            // --- 1. RENDER DATA-FOR ---
            root.querySelectorAll("[data-for]").forEach(container => {
                if (container.parentElement.closest('[data-for]')) return;
                if (isProtected(container)) return;

                const listProp = container.getAttribute("data-for");
                if (!container.firstElementChild) return;

                const template = container.firstElementChild.cloneNode(true);
                container._template = template;

                const { v } = resolveValue(listProp); // Resolve ban đầu
                _renderListRecursive(container, template, v || state[listProp]);

                subcribe(listProp, v => _renderListRecursive(container, template, v));
            });

            // --- 2. GLOBAL ELEMENTS RENDERING (Đã Fix Logic) ---
            // [FIX] Giờ đây dùng resolveValue thay vì truy cập trực tiếp state[p]
            // Để hỗ trợ cả Computed Property ở Global Scope
            const els = root.querySelectorAll("*");
            els.forEach(el => {
                if (el.closest('[data-for]')) return;
                if (isProtected(el)) return;

                // Helper bind global
                const bindGlobal = (attrName, callback) => {
                    const prop = el.getAttribute(attrName);
                    if (prop) {
                        const { v, s, p } = resolveValue(prop); // Dùng resolveValue để lấy cả computed
                        if (v !== undefined) {
                            callback(v);
                            // Subscribe nếu là Global state hoặc Computed
                            if (s === 'g' || s === 'c') subcribe(p, callback);
                        }
                    }
                }

                // Text
                const txt = el.getAttribute("data-text");
                if(txt) bindGlobal("data-text", v => el.textContent = v);

                // Model (Input 2 chiều - Chỉ hỗ trợ state gốc, không computed)
                const mod = el.getAttribute("data-model");
                if (mod) {
                    el.value = state[mod];
                    subcribe(mod, v => el.value = v);
                    el.addEventListener("input", () => state[mod] = el.value);
                }

                // Class [FIXED]
                const cls = el.getAttribute("data-class");
                if (cls) {
                    const [c, propName] = cls.split(':');
                    const { v, s, p } = resolveValue(propName);
                    const updateClass = val => val ? el.classList.add(c) : el.classList.remove(c);
                    if (v !== undefined) {
                        updateClass(v);
                        if (s === 'g' || s === 'c') subcribe(p, updateClass);
                    }
                }

                // Show [FIXED]
                if (el.hasAttribute('data-show')) {
                    const propName = el.getAttribute('data-show');
                    const { v, s, p } = resolveValue(propName);
                    const updateShow = val => el.style.display = val ? '' : 'none';
                    if (v !== undefined) {
                        updateShow(v);
                        if (s === 'g' || s === 'c') subcribe(p, updateShow);
                    }
                }

                // Generic Bind (src, href...)
                Array.from(el.attributes).forEach(attr => {
                    if (attr.name.startsWith("data-bind:")) {
                        const attrName = attr.name.replace("data-bind:", "");
                        const propName = attr.value;
                        const { v, s, p } = resolveValue(propName);
                        if (v !== undefined) {
                            el.setAttribute(attrName, v);
                            if (s === 'g' || s === 'c') subcribe(p, val => el.setAttribute(attrName, val));
                        }
                    }
                    if (attr.name.startsWith("data-on:")) {
                        el.addEventListener(attr.name.replace("data-on:", ""), e => method[attr.value](state, e));
                    }
                });
            });

            // Tính toán computed lần đầu để kích hoạt các giá trị
            recalcComputed();
            if (mounted) mounted(state);
        }

        return { mount, state, method }
    },
    
    // ... (Giữ nguyên phần createRouter, router, cookies) ...
    createRouter(routes, appContainerId, onNavigated) {
        const appContainer = document.getElementById(appContainerId);
        let currentRouteConfig = null;
        const matchRoute = (routePattern, actualPath) => {
            const routeParts = routePattern.split('/').filter(Boolean);
            const actualParts = actualPath.split('/').filter(Boolean);
            if (routeParts.length !== actualParts.length) return null;
            const params = {};
            for (let i = 0; i < routeParts.length; i++) {
                if (routeParts[i].startsWith(':')) {
                    params[routeParts[i].slice(1)] = actualParts[i];
                } else if (routeParts[i] !== actualParts[i]) {
                    return null;
                }
            }
            return params;
        };
        const router = async () => {
            let rawHash = window.location.hash.slice(1) || '/';
            const [path, queryString] = rawHash.split('?');
            const query = {};
            if (queryString) {
                const searchParams = new URLSearchParams(queryString);
                for (const [key, value] of searchParams) {
                    query[key] = value;
                }
            }
            let matchedConfig = null;
            let params = {};
            if (routes[path]) {
                matchedConfig = routes[path];
            } else {
                for (const pattern of Object.keys(routes)) {
                    const p = matchRoute(pattern, path);
                    if (p) {
                        matchedConfig = routes[pattern];
                        params = p;
                        break;
                    }
                }
            }
            if (typeof matchedConfig === 'string') {
                matchedConfig = { template: matchedConfig };
            }
            if (!matchedConfig) {
                appContainer.innerHTML = '<div class="p-4">404 - Not Found</div>';
                return;
            }
            if (currentRouteConfig && currentRouteConfig.onLeave) {
                currentRouteConfig.onLeave();
            }
            if (matchedConfig.onEnter) {
                matchedConfig.onEnter(params, query);
            }
            try {
                if (!currentRouteConfig || currentRouteConfig.template !== matchedConfig.template) {
                    const res = await fetch(matchedConfig.template);
                    if (!res.ok) throw new Error("File not found");
                    const html = await res.text();
                    appContainer.innerHTML = html;
                }
                currentRouteConfig = matchedConfig;
                if (onNavigated) onNavigated(params, query);
            } catch (err) {
                console.error(err);
                appContainer.innerHTML = `<div class="p-4 error">Load Error</div>`;
            }
        };
        window.addEventListener('hashchange', router);
        window.addEventListener('load', router);
    },

    router: {
        push(path) { window.location.hash = path; },
        back() { window.history.back(); },
        go(n) { window.history.go(n); }
    },

    cookies: {
        get(name) { const v = document.cookie.match('(^|;) ?' + name + '=([^;]*)(;|$)'); return v ? v[2] : null; },
        set(name, value, days = 7) { const d = new Date(); d.setTime(d.getTime() + 24 * 60 * 60 * 1000 * days); document.cookie = `${name}=${value};path=/;expires=${d.toGMTString()}`; },
        remove(name) { this.set(name, '', -1); }
    }
}