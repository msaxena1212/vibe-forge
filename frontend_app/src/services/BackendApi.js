import axios from "axios";

export const api = axios.create({
  baseURL: "https://vibeforgeapi.vibeforgeretail.com/api",
});


export const api2 = axios.create({
  baseURL: "https://vibeforgeai.vibeforgeretail.com/api/v1/",
});

// Add request interceptor to api2 for automatic token injection
api2.interceptors.request.use((config) => {
  const token = localStorage.getItem("accessToken");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("accessToken");

  const noAuthEndpoints = ["/login", "/signup/", "/verify-email", "/resend-otp"];

  if (token && !noAuthEndpoints.some((url) => config.url.includes(url))) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

const refreshAccessToken = async () => {
  const refreshToken = localStorage.getItem("refreshToken");
  if (!refreshToken) throw new Error("No refresh token");

  const response = await api.post("/token/refresh/", {
    refresh: refreshToken,
  });

  localStorage.setItem("accessToken", response.data.access);
  return response.data.access;
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    const isTokenExpired =
      error.response?.data?.code === "token_not_valid" &&
      error.response?.data?.messages?.[0]?.message === "Token is expired";

    if (isTokenExpired && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        const newAccessToken = await refreshAccessToken();

        api.defaults.headers.common.Authorization = `Bearer ${newAccessToken}`;
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;

        return api(originalRequest);
      } catch (err) {
        console.log(err)
        localStorage.clear();
        window.location.href = "/login";
      }
    }

    return Promise.reject(error);
  }
);



export default api;
