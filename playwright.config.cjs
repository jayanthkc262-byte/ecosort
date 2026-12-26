const {defineConfig}=require('@playwright/test')
module.exports=defineConfig({
  testDir:'./tests', testMatch:'**/*.spec.cjs',
  use:{baseURL:'http://127.0.0.1:8001',acceptDownloads:true},
  webServer:{command:'python -m uvicorn app:app --port 8001',url:'http://127.0.0.1:8001/api/health',env:{ECOSORT_DB:'ci-tests.sqlite3'},reuseExistingServer:false}
})
