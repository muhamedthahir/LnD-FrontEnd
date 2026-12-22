import { configureStore } from '@reduxjs/toolkit'
import masterDataReducer from './masterDataSlice.js'
import dashboardReducer from './dashboardSlice.js'

// Each authenticated workspace owns its store, including all in-flight thunk dispatches.
export const createSessionStore = () => configureStore({
  reducer: {
    masterData: masterDataReducer,
    dashboard: dashboardReducer
  },
  // Enable Redux DevTools in development
  devTools: process.env.NODE_ENV !== 'production'
})

