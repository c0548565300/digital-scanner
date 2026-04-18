import axios from 'axios';
import {type CustomerPayload,type SurveyAnalysisResult } from '../types/types';
// לשנות לENV משתנה בסוף כמובן, זה רק לדוגמה
const API_BASE_URL = 'http://localhost:8000';

const api = axios.create({
  baseURL: API_BASE_URL,
});

export const apiClient = {
  createCase: async (payload: CustomerPayload) => {
    const response = await api.post('/create-case', {
      customer_payload: payload,
    });
    return response.data; 
  },

  analyzeImage: async (caseId: string, category: string, imageFile: File) => {
    const formData = new FormData();
    formData.append('case_id', caseId);
    formData.append('category', category);
    formData.append('image', imageFile);

    const response = await api.post('/analyze-image', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data; 
  },

  
  finalizeCase: async (caseId: string) => {
    const formData = new FormData();
    formData.append('case_id', caseId);

    const response = await api.post('/finalize-case', formData);
    return response.data; // מחזיר את ה-decision של ה-Underwriter
  },
};