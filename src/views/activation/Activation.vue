<template>
  <main class="activation-page">
    <div class="activation-shell">
      <header class="page-header">
        <div class="brand-mark">廉镜 · 授权管理</div>
        <h1>软件激活</h1>
        <p>导出本机申请表，取得许可证文件后导入激活。</p>
      </header>

      <div class="workflow-grid">
        <section class="workflow-panel" aria-labelledby="application-title">
          <div class="section-heading">
            <span class="step-number">1</span>
            <div>
              <h2 id="application-title">导出许可证申请表</h2>
              <p>申请表会自动包含当前设备标识和软件版本。</p>
            </div>
          </div>

          <el-form
            ref="applicationFormRef"
            class="application-form"
            :model="application"
            :rules="applicationRules"
            label-position="top"
          >
            <div class="form-row">
              <el-form-item label="申请单位" prop="organization">
                <el-input v-model="application.organization" maxlength="120" placeholder="请输入单位名称" />
              </el-form-item>
              <el-form-item label="申请人" prop="applicant">
                <el-input v-model="application.applicant" maxlength="80" placeholder="请输入申请人" />
              </el-form-item>
            </div>
            <el-form-item label="联系方式" prop="contact">
              <el-input v-model="application.contact" maxlength="120" placeholder="电话或邮箱" />
            </el-form-item>
            <el-form-item label="备注（选填）">
              <el-input
                v-model="application.remark"
                type="textarea"
                :rows="3"
                maxlength="500"
                show-word-limit
                placeholder="可填写设备位置、使用部门等信息"
              />
            </el-form-item>
          </el-form>

          <el-button
            class="primary-action"
            type="primary"
            size="large"
            :icon="Download"
            :loading="exporting"
            @click="exportApplication"
          >
            导出申请表
          </el-button>
        </section>

        <section class="workflow-panel activation-panel" aria-labelledby="activation-title">
          <div class="section-heading">
            <span class="step-number">2</span>
            <div>
              <h2 id="activation-title">导入许可证文件</h2>
              <p>系统会校验签名、有效期以及设备绑定信息。</p>
            </div>
          </div>

          <div class="license-dropzone">
            <el-icon class="license-icon"><DocumentChecked /></el-icon>
            <strong>许可证文件</strong>
            <span>支持 .sjlic 格式</span>
          </div>

          <el-button
            class="primary-action"
            type="primary"
            size="large"
            :icon="Upload"
            :loading="activating"
            @click="importAndActivate"
          >
            导入并激活
          </el-button>
        </section>
      </div>

      <div v-if="errorMsg" class="error-message" role="alert">
        {{ errorMsg }}
      </div>
    </div>
  </main>
</template>

<script setup>
import { reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { DocumentChecked, Download, Upload } from '@element-plus/icons-vue'
import { useRouter } from 'vue-router'

const router = useRouter()
const application = reactive({
  organization: '',
  applicant: '',
  contact: '',
  remark: '',
})
const applicationFormRef = ref()
const applicationRules = {
  organization: [{ required: true, whitespace: true, message: '请输入申请单位', trigger: 'blur' }],
  applicant: [{ required: true, whitespace: true, message: '请输入申请人', trigger: 'blur' }],
  contact: [{ required: true, whitespace: true, message: '请输入联系方式', trigger: 'blur' }],
}
const exporting = ref(false)
const activating = ref(false)
const errorMsg = ref('')

const getErrorMessage = (error, fallback) => (
  error instanceof Error && error.message ? error.message : fallback
)

const unwrapSelectedFile = (result) => (
  result && !result.canceled && Array.isArray(result.filePaths) ? result.filePaths[0] || '' : ''
)

const localizedReason = (reason) => ({
  'Invalid license format': '许可证文件格式无效',
  'Invalid signature': '许可证签名校验失败',
  'Machine ID mismatch': '许可证与当前设备不匹配',
  'License expired': '许可证已过期',
  'Malformed license data': '许可证数据已损坏',
  'Missing signature': '许可证缺少签名',
}[reason] || reason || '无效的许可证')

const exportApplication = async () => {
  if (!applicationFormRef.value) return
  try {
    await applicationFormRef.value.validate()
  } catch {
    return
  }

  if (!window.electronAPI?.license || !window.electronAPI?.file) {
    errorMsg.value = '无法连接到桌面端服务'
    return
  }

  exporting.value = true
  errorMsg.value = ''
  try {
    const exported = await window.electronAPI.license.createApplication({
      organization: application.organization.trim(),
      applicant: application.applicant.trim(),
      contact: application.contact.trim(),
      remark: application.remark.trim(),
    })
    const filePath = await window.electronAPI.file.selectSaveFile({
      title: '导出许可证申请表',
      defaultPath: exported.fileName,
      filters: [{ name: '许可证申请表', extensions: ['sjreq'] }],
    })
    if (!filePath) return

    const result = await window.electronAPI.file.writeTextFile({
      filePath,
      content: exported.content,
    })
    if (result && result.success === false) {
      throw new Error(result.error || '申请表写入失败')
    }
    ElMessage.success('许可证申请表已导出')
  } catch (error) {
    errorMsg.value = getErrorMessage(error, '导出申请表失败')
  } finally {
    exporting.value = false
  }
}

const importAndActivate = async () => {
  if (!window.electronAPI?.license || !window.electronAPI?.file) {
    errorMsg.value = '无法连接到桌面端服务'
    return
  }

  activating.value = true
  errorMsg.value = ''
  try {
    const selected = unwrapSelectedFile(await window.electronAPI.file.selectImportFile({
      title: '导入许可证文件',
      filters: [{ name: '许可证文件', extensions: ['sjlic'] }],
    }))
    if (!selected) return

    const content = await window.electronAPI.file.readText(selected)
    const result = await window.electronAPI.license.activateDocument(content)
    if (!result.valid) {
      errorMsg.value = `激活失败：${localizedReason(result.reason)}`
      return
    }

    ElMessage.success('激活成功')
    await router.replace('/')
  } catch (error) {
    errorMsg.value = getErrorMessage(error, '导入许可证失败')
  } finally {
    activating.value = false
  }
}
</script>

<style scoped>
* { box-sizing: border-box; }

.activation-page {
  width: 100vw;
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 28px;
  color: #26332f;
  background: #f3f5f4;
}

.activation-shell {
  width: min(100%, 980px);
  overflow: hidden;
  border: 1px solid #d8dfdc;
  border-radius: 8px;
  background: #ffffff;
  box-shadow: 0 10px 30px rgba(31, 49, 43, 0.08);
}

.page-header {
  padding: 30px 34px 25px;
  border-bottom: 1px solid #e2e7e5;
}

.brand-mark {
  margin-bottom: 5px;
  color: #34705b;
  font-size: 13px;
  font-weight: 700;
}

.page-header h1 {
  margin: 0;
  font-size: 27px;
  letter-spacing: 0;
}

.page-header p,
.section-heading p {
  margin: 6px 0 0;
  color: #76837f;
  font-size: 13px;
}

.workflow-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(300px, 0.75fr);
}

.workflow-panel {
  min-width: 0;
  padding: 30px 34px 34px;
}

.workflow-panel + .workflow-panel {
  border-left: 1px solid #e2e7e5;
  background: #fafbfa;
}

.section-heading {
  display: grid;
  grid-template-columns: 32px minmax(0, 1fr);
  gap: 11px;
  align-items: start;
}

.section-heading h2 {
  margin: 2px 0 0;
  font-size: 17px;
  letter-spacing: 0;
}

.step-number {
  display: grid;
  width: 30px;
  height: 30px;
  place-items: center;
  border-radius: 50%;
  color: #ffffff;
  background: #34705b;
  font-size: 13px;
  font-weight: 700;
}

.application-form { margin-top: 24px; }
.form-row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.application-form :deep(.el-form-item) { margin-bottom: 16px; }
.application-form :deep(.el-form-item__label) { color: #52605b; font-weight: 700; }

.primary-action {
  width: 100%;
  min-height: 42px;
  margin-top: 6px;
}

.license-dropzone {
  min-height: 210px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  margin: 28px 0 20px;
  border: 1px dashed #aebdb7;
  border-radius: 6px;
  background: #ffffff;
}

.license-icon { margin-bottom: 14px; color: #34705b; font-size: 38px; }
.license-dropzone strong { font-size: 15px; }
.license-dropzone span { margin-top: 6px; color: #85918d; font-size: 12px; }

.error-message {
  padding: 12px 34px;
  border-top: 1px solid #efd4d2;
  color: #b33e38;
  background: #fff7f6;
  font-size: 13px;
}

@media (max-width: 760px) {
  .activation-page { place-items: start center; padding: 14px; }
  .workflow-grid { grid-template-columns: 1fr; }
  .workflow-panel + .workflow-panel { border-top: 1px solid #e2e7e5; border-left: 0; }
  .form-row { grid-template-columns: 1fr; gap: 0; }
  .page-header, .workflow-panel { padding-inline: 22px; }
}
</style>
