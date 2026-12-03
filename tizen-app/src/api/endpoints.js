import { api } from './client';
import { normalizeLiveData, normalizeHomeData, normalizeItem } from './normalizer';

function wrapData(fn) {
  return function(res) {
    if (res && res.data !== undefined) res.data = fn(res.data);
    return res;
  };
}

// Auth
export const login = (data) => api.post('api/portalCore/v8/login', data);
export const register = (data) => api.post('api/portalCore/register', data);
export const activeDevice = (data) => api.post('api/portalCore/v8/active', data);
export const logout = () => api.post('api/portalCore/v5/loginOut');
export const getQrToken = () => api.get('api/portalCore/qr/token');
export const checkQrResult = (params) => api.get('api/portalCore/v5/qr/getResult', params);
export const sendEmailCode = (data) => api.post('api/portalCore/v2/sendEmailVerifyCode', data);
export const validateCode = (data) => api.post('api/portalCore/v2/validateVerifyCode', data);
export const resetPassword = (data) => api.post('api/portalCore/v4/resetPwd', data);
export const pwdCheck = (data) => api.post('api/portalCore/pwdCheck', data);

// Config
export const getConfig = () => api.get('api/portalCore/config/get');
export const getSlbInfo = () => api.get('api/portalCore/v14/getSlbInfo');
export const getPropertiesInfo = () => api.get('api/portalCore/getPropertiesInfo');
export const heartbeat = () => api.post('api/portalCore/v5/heartbeat');
export const terminalAuth = (data) => api.post('api/portalCore/terminalAuth', data);
export const updateDevice = (data) => api.post('api/portalCore/device/updateOrInsert', data);

// Home
export const getHome = (params) => api.get('api/portalCore/getHome', params).then(wrapData(normalizeHomeData));
export const getNextColumns = (params) => api.get('api/portalCore/getNextColumns', params);
export const getColumnContents = (params) => api.get('api/portalCore/v3/getColumnContents', params);
export const getRecommends = (params) => api.get('api/portalCore/v3/getRecommends', params);
export const getRecommendColumnContents = (params) => api.get('api/portalCore/getRecommendColumnContents', params);

// VOD
export const getItemData = (params) => api.get('api/portalCore/v4/getItemData', params).then(wrapData(normalizeItem));
export const getShelveData = (params) => api.get('api/portalCore/v3/getShelveData', params);
export const filterGenre = (params) => api.get('api/portalCore/v3/filterGenre', params);
export const filterByContent = (params) => api.get('api/portalCore/v3/filterByContent', params);
export const startPlayVOD = (data) => api.post('api/portalCore/v10/startPlayVOD', data);
export const getColumnRecommend = (params) => api.get('api/portalCore/v3/getColumnRecommendResource', params);

// Live TV
export const getLiveData = (params) => api.get('api/portalCore/v6/getLiveData', params).then(wrapData(normalizeLiveData));
export const startPlayLive = (data) => api.post('api/portalCore/v4/startPlayLive', data);
export const startPlayBTV = (data) => api.post('api/portalCore/v6/startPlayBTV', data);
export const getProgram = (params) => api.get('api/portalCore/v3/getProgram', params);
export const getAllbackProgram = (params) => api.get('api/portalCore/getAllbackProgram', params);

// EPG / Sports
export const getLineUps = (params) => api.get('api/portalCore/epg/v2/getLineUps', params);
export const getAllMatch = (params) => api.get('api/portalCore/epg/v2/getAllMatch', params);
export const getTeamEvent = (params) => api.get('api/portalCore/epg/v2/getTeamEvent', params);
export const getScoreboard = (params) => api.get('api/portalCore/epg/v2/getScoreboard', params);
export const getMatchDetail = (params) => api.get('api/portalCore/epg/v2/getMatchDetail', params);
export const getShelveMatch = (params) => api.get('api/portalCore/epg/v2/getShelveMatch', params);
export const getFootballMatch = (params) => api.get('api/portalCore/epg/v3/getFootballMatch', params);
export const getNearestMatch = (params) => api.get('api/portalCore/epg/v5/getNearestMatch', params);

// Search
export const searchByName = (params) => api.get('api/portalCore/v3/searchByName', params);
export const searchByContent = (params) => api.get('api/portalCore/v3/searchByContent', params);
export const searchResourceOrPerson = (params) => api.get('api/portalCore/searchResourceOrPerson', params);
export const liveSearchByName = (params) => api.get('api/portalCore/liveSearchByName', params);
export const blSearchByName = (params) => api.get('api/portalCore/blSearchByName', params);

// User
export const getPerson = () => api.get('api/portalCore/getPerson');
export const setPassword = (data) => api.post('api/portalCore/setPassword', data);
export const getFavorite = (params) => api.get('api/portalCore/getFavorite', params);
export const addFavorite = (data) => api.post('api/portalCore/v2/addFavorite', data);
export const delFavorite = (data) => api.post('api/portalCore/delFavorite', data);
export const getSubscribe = (params) => api.get('api/portalCore/getSubscribe', params);
export const addSubscribe = (data) => api.post('api/portalCore/addSubscribe', data);
export const delSubscribe = (data) => api.post('api/portalCore/delSubscribe', data);
export const getInviteCode = () => api.get('api/portalCore/v2/getInviteCode');
export const getItemByPerson = (params) => api.get('api/portalCore/getItemByPerson', params);
export const getFree = () => api.get('api/portalCore/v2/getFree');
export const exchange = (data) => api.post('api/portalCore/v5/exchange', data);
export const getAuthInfo = () => api.get('api/portalCore/v9/getAuthInfo');
export const getDeviceList = () => api.get('api/portalCore/device-management/getDevice');
export const deleteDevice = (data) => api.post('api/portalCore/device-management/deleteDevice', data);
export const getBaseTime = () => api.get('api/portalCore/getBaseTime');
export const getAreaCode = () => api.get('api/portalCore/getAreaCode');

// Purchase
export const getPackageCustomization = () => api.get('api/portalCore/package/getPackageCustomization');
export const getOrderInfo = (params) => api.get('api/portalCore/package/getOrderInfo', params);
export const apkQueryCoupon = () => api.get('api/portalCore/apkQueryCoupon');
export const apkReceiveCoupon = (data) => api.post('api/portalCore/apkReceiveCoupon', data);
export const getExchangeOrderInfo = (params) => api.get('api/portalCore/getExchangeOrderInfo', params);
export const getSnToken = () => api.get('api/portalCore/v3/snToken');

// Feedback
export const userFeedBack = (data) => api.post('api/portalCore/feedback/userFeedBack', data);
export const getCustomerService = () => api.get('api/portalCore/feedback/getCustomerService');
