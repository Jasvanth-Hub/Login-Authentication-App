import axios from 'axios';
const { resolveApiBaseUrl } = require('../config/apiBaseUrl');
const BASE_URL = resolveApiBaseUrl(
    process.env.REACT_APP_API_BASE_URL,
    process.env.NODE_ENV === 'production'
);

const responseMessage = (response, fallback) => {
    if (response.status >= 500) return fallback;
    const message = response.data && response.data.message;
    return typeof message === "string" && message.trim() ? message : fallback;
};

const requestErrorMessage = (error, fallback) => {
    const response = error && error.response;
    if (!response || response.status >= 500) return fallback;
    const message = response.data && response.data.message;
    return typeof message === "string" && message.trim() ? message : fallback;
};

const resultForFailure = (dispatch, type, message, response = null) => {
    dispatch({ type, payload: message });
    const code = response && response.data && response.data.code;
    return { success: false, message, ...(code ? { code } : {}) };
};


export const loginUser = (email, password) => async (dispatch) => {
    const fallback = "Login failed. Please check your details and try again.";
    try {
        dispatch({
            type: "LoginRequest",
        });

        const response = await axios.post(
            `${BASE_URL}/login`,
            { email, password },
            {
                headers: {
                    'Content-Type': 'application/json',
                },
                withCredentials: true,
                validateStatus: function (status) {
                    return status < 500;
                },
            }
        );

        if (response.status >= 200 && response.status < 300 && response.data && response.data.success && response.data.user) {
            dispatch({
                type: "LoginSuccess",
                payload: response.data,
            });
            return { success: true, message: responseMessage(response, "Logged in successfully.") };
        }
        return resultForFailure(dispatch, "LoginFailure", responseMessage(response, fallback), response);
    } catch (error) {
        return resultForFailure(dispatch, "LoginFailure", requestErrorMessage(error, fallback), error && error.response);
    }
};



export const loadUser = () => async (dispatch) => {
    const fallback = "Unable to verify your session. Please sign in again.";
    try {
        dispatch({
            type: "LoadUserRequest"
        })

        const response = await axios.get(`${BASE_URL}/myprofile`, {
            withCredentials: true,
            validateStatus: function (status) {
                return status < 500;
            },
        })

        if (response.status >= 200 && response.status < 300 && response.data && response.data.success && response.data.user) {
            dispatch({
                type: "LoadUserSuccess",
                payload: response.data
            })
            return { success: true, user: response.data.user };
        }

        return resultForFailure(dispatch, "LoadUserError", responseMessage(response, fallback), response);
    } catch (error) {
        return resultForFailure(dispatch, "LoadUserFailure", requestErrorMessage(error, fallback), error && error.response);
    }
}


export const registerUser = (name, email, password, avatar) => async (dispatch) => {
    const fallback = "Registration failed. Please try again.";
    try {

        dispatch({
            type: "RegisterRequest"
        })

        const response = await axios.post(`${BASE_URL}/register`, { name, email, password, avatar }, {
            headers: {
                'Content-Type': 'application/json'
            },
            withCredentials: true,
            validateStatus: function (status) {
                return status < 500;
            },
        })
        if (response.status >= 200 && response.status < 300 && response.data && response.data.success && response.data.user) {
            dispatch({
                type: "RegisterSuccess",
                payload: response.data
            })
            return { success: true, message: responseMessage(response, "Registration successful.") };
        }
        return resultForFailure(dispatch, "RegisterFailure", responseMessage(response, fallback), response);
    } catch (error) {
        return resultForFailure(dispatch, "RegisterFailure", requestErrorMessage(error, fallback), error && error.response);
    }
}

export const googleAuthUser = (credential) => async (dispatch) => {
    const fallback = "Google authentication could not be completed. Please try again.";
    dispatch({ type: "GoogleAuthRequest" });

    if (typeof credential !== "string" || !credential.trim()) {
        return resultForFailure(dispatch, "GoogleAuthFailure", "Google did not return a valid sign-in credential.");
    }

    try {
        const response = await axios.post(`${BASE_URL}/google`, { credential }, {
            headers: {
                "Content-Type": "application/json",
                "x-auth-request": "google-sign-in",
            },
            withCredentials: true,
            validateStatus: (status) => status < 500,
        });

        if (response.status >= 200 && response.status < 300 && response.data && response.data.success && response.data.user) {
            dispatch({ type: "GoogleAuthSuccess", payload: response.data });
            return { success: true, message: responseMessage(response, "Signed in with Google successfully.") };
        }
        return resultForFailure(dispatch, "GoogleAuthFailure", responseMessage(response, fallback), response);
    } catch (error) {
        return resultForFailure(dispatch, "GoogleAuthFailure", requestErrorMessage(error, fallback), error && error.response);
    }
};

export const UpdateUser = (name, email, avatar) => async (dispatch) => {
    const fallback = "Profile update failed. Please try again.";
    try {

        dispatch({
            type: "UpdateUserRequest"
        })

        const response = await axios.put(`${BASE_URL}/updateprofile`, { name, email, avatar }, {
            headers: {
                'Content-Type': 'application/json'
            },
            withCredentials: true
        })

        const data = response.data;
        if (response.status < 200 || response.status >= 300 || !data || !data.success || !data.user) {
            return resultForFailure(dispatch, "UpdateUserFailure", responseMessage(response, fallback), response);
        }

        dispatch({
            type: "UpdateUserSuccess",
            payload: data
        })
        return {
            success: true,
            message: responseMessage(response, "Profile updated successfully."),
            user: data.user,
        };

    } catch (error) {
        return resultForFailure(dispatch, "UpdateUserFailure", requestErrorMessage(error, fallback), error && error.response);
    }
}

export const UpdatePassword = (oldPassword, newPassword) => async (dispatch) => {
    const fallback = "Password update failed. Please try again.";
    try {

        dispatch({
            type: "UpdatePasswordRequest",
        })

        const response = await axios.put(`${BASE_URL}/updatepassword`, { oldPassword, newPassword }, {
            headers: {
                'Content-Type': 'application/json'
            },
            withCredentials: true,
            validateStatus: function (status) {
                return status < 500;
            }
        })

        if (response.status >= 200 && response.status < 300 && response.data && response.data.success) {
            dispatch({
                type: "UpdatePasswordSuccess",
                payload: response.data
            })
            return { success: true, message: responseMessage(response, "Password updated successfully.") };
        }

        return resultForFailure(dispatch, "UpdatePasswordFailure", responseMessage(response, fallback), response);
    } catch (error) {
        return resultForFailure(dispatch, "UpdatePasswordFailure", requestErrorMessage(error, fallback), error && error.response);
    }
}


export const logoutUser = () => async (dispatch) => {
    const fallback = "Logout failed. Please try again.";
    try {
        dispatch({
            type: "LogoutUserRequest",
        });

        const response = await axios.get(`${BASE_URL}/logout`, {
            withCredentials: true, // Ensure cookies are sent
        });

        if (response.status < 200 || response.status >= 300 || !response.data || !response.data.success) {
            return resultForFailure(dispatch, "LogoutUserFailure", responseMessage(response, fallback), response);
        }
        dispatch({
            type: "LogoutUserSuccess",
            payload: response.data
        });
        return { success: true, message: responseMessage(response, "Logged out successfully.") };
    } catch (error) {
        return resultForFailure(dispatch, "LogoutUserFailure", requestErrorMessage(error, fallback), error && error.response);
    }
};


export const deleteMyProfile = () => async (dispatch) => {
    const fallback = "Account deletion failed. Please try again.";
    try {
        dispatch({
            type: "DeleteProfileRequest",
        });

        const response = await axios.delete(`${BASE_URL}/deleteaccount`, {
            withCredentials: true, // Ensure cookies are sent
        });

        if (response.status < 200 || response.status >= 300 || !response.data || !response.data.success) {
            return resultForFailure(dispatch, "DeleteProfileFailure", responseMessage(response, fallback), response);
        }
        dispatch({
            type: "DeleteProfileSuccess",
            payload: response.data,
        });
        return { success: true, message: responseMessage(response, "Account deleted successfully.") };
    } catch (error) {
        return resultForFailure(dispatch, "DeleteProfileFailure", requestErrorMessage(error, fallback), error && error.response);
    }
};
