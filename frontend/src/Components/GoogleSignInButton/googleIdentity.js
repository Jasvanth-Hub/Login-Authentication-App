const GIS_SCRIPT_ID = "google-identity-services-sdk";
const GIS_SCRIPT_URL = "https://accounts.google.com/gsi/client";

let scriptPromise = null;
let initializedClientId = null;
let activeCredentialHandler = null;

const getIdentityApi = () => window.google && window.google.accounts && window.google.accounts.id;

export const loadGoogleIdentity = () => {
  const identityApi = getIdentityApi();
  if (identityApi) return Promise.resolve(identityApi);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve, reject) => {
    let script = document.getElementById(GIS_SCRIPT_ID);
    const shouldAppend = !script;
    if (!script) {
      script = document.createElement("script");
      script.id = GIS_SCRIPT_ID;
      script.src = GIS_SCRIPT_URL;
      script.async = true;
      script.defer = true;
    }

    const cleanup = () => {
      script.removeEventListener("load", onLoad);
      script.removeEventListener("error", onError);
    };
    const onLoad = () => {
      cleanup();
      const loadedApi = getIdentityApi();
      if (loadedApi) resolve(loadedApi);
      else reject(new Error("Google Identity Services did not initialize."));
    };
    const onError = () => {
      cleanup();
      reject(new Error("Google Identity Services could not be loaded."));
    };

    script.addEventListener("load", onLoad, { once: true });
    script.addEventListener("error", onError, { once: true });
    if (getIdentityApi()) onLoad();
    else if (shouldAppend) document.head.appendChild(script);
  }).catch((error) => {
    scriptPromise = null;
    const failedScript = document.getElementById(GIS_SCRIPT_ID);
    if (failedScript) failedScript.remove();
    throw error;
  });

  return scriptPromise;
};

export const initializeGoogleIdentity = async (clientId, credentialHandler) => {
  const identityApi = await loadGoogleIdentity();
  activeCredentialHandler = credentialHandler;

  if (initializedClientId !== clientId) {
    identityApi.initialize({
      client_id: clientId,
      ux_mode: "popup",
      callback: (response) => {
        if (activeCredentialHandler) activeCredentialHandler(response);
      },
    });
    initializedClientId = clientId;
  }

  return identityApi;
};

export const unregisterGoogleCredentialHandler = (credentialHandler) => {
  if (activeCredentialHandler === credentialHandler) activeCredentialHandler = null;
};

export const disableGoogleAutoSelect = () => {
  const identityApi = getIdentityApi();
  if (identityApi && typeof identityApi.disableAutoSelect === "function") {
    try {
      identityApi.disableAutoSelect();
    } catch (_) {
      // Auto-select cleanup must not interrupt a completed application logout.
    }
  }
};

export const resetGoogleIdentityForTests = () => {
  scriptPromise = null;
  initializedClientId = null;
  activeCredentialHandler = null;
  const script = document.getElementById(GIS_SCRIPT_ID);
  if (script) script.remove();
  delete window.google;
};
