export const isLanShared = import.meta.env.VITE_DATA_MODE === 'LAN_SHARED_JSON'
export const useMockAuth = !isLanShared && import.meta.env.VITE_USE_MOCK_AUTH === 'true'
