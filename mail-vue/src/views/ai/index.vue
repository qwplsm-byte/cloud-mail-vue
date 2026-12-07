<template>
  <div class="ai-page">
    <!-- 左侧半身 Live2D 形象; 关闭开关或没有任何模型时整块不渲染, 布局自动降级回原来的全屏对话 -->
    <aside v-if="live2dShown" class="ai-live2d">
      <div class="live2d-glow"></div>
      <Live2DView ref="live2dRef"
                  :url="currentLive2d.type === 'url' ? currentLive2d.url : ''"
                  :local-id="currentLive2d.type === 'local' ? currentLive2d.id : ''"
                  @ready="live2dError = ''" @error="onLive2dError"/>
      <div class="live2d-foot">
        <span class="live2d-name">{{ currentLive2d.name }}</span>
        <button class="live2d-btn" :title="$t('aiLive2dTitle')" @click="live2dVisible = true">
          <Icon icon="mdi:tune-variant" :width="15" :height="15"/>
        </button>
      </div>
      <div v-if="live2dError" class="live2d-err">{{ live2dError }}</div>
    </aside>

    <div class="ai-right">
    <div class="ai-head">
      <div class="head-badge">
        <img class="badge-img" :src="whaleAvatar" alt=""/>
      </div>
      <div class="head-text">
        <div class="head-title">{{ $t('aiAssistant') }}</div>
        <div class="head-sub">{{ $t('aiAssistantDesc') }}</div>
      </div>
      <el-button text class="head-memory" :title="$t('aiMemoryTitle')" @click="openMemory">
        <Icon icon="mdi:brain" :width="16" :height="16" />
        <span>{{ $t('aiMemory') }}</span>
      </el-button>
      <el-button text class="head-live2d" :title="$t('aiLive2dTitle')" @click="live2dVisible = true">
        <Icon icon="mdi:account-star-outline" :width="16" :height="16" />
        <span>{{ $t('aiLive2d') }}</span>
      </el-button>
      <el-button v-if="messages.length" text class="head-clear" @click="clearConversation">
        <Icon icon="mdi:broom" :width="16" :height="16" />
        <span>{{ $t('aiClear') }}</span>
      </el-button>
    </div>

    <el-scrollbar ref="scrollRef" class="ai-body">
      <div class="ai-inner">
        <!-- 空状态：介绍 + 预设指令 -->
        <div v-if="!messages.length" class="ai-empty">
          <div class="empty-badge">
            <img class="badge-img" :src="whaleAvatar" alt=""/>
          </div>
          <div class="empty-title">{{ $t('aiIntro') }}</div>
          <div class="empty-desc">{{ $t('aiIntroDesc') }}</div>

          <div class="preset-label">{{ $t('aiPresetTitle') }}</div>
          <div class="preset-grid">
            <button v-for="preset in presetList" :key="preset.key" class="preset-card" :class="{ 'is-danger': preset.danger }" @click="usePreset(preset)">
              <Icon :icon="preset.icon" :width="18" :height="18" />
              <span class="preset-name">{{ $t(preset.label) }}</span>
              <Icon class="preset-arrow" icon="mdi:arrow-top-right" :width="15" :height="15" />
            </button>
          </div>
        </div>

        <!-- 对话消息 -->
        <div v-for="msg in messages" :key="msg.id" class="msg-row" :class="msg.role">
          <template v-if="msg.role === 'user'">
            <div class="user-bubble">
              <!-- 本轮上传的附件: 图片给缩略图, 文本文件只显示文件名 -->
              <div v-if="msg.attachments && msg.attachments.length" class="bubble-attach">
                <template v-for="file in msg.attachments" :key="file.key">
                  <img v-if="file.type === 'image' && file.dataUrl" class="bubble-thumb" :src="file.dataUrl" alt=""/>
                  <span class="bubble-file">
                    <Icon icon="mdi:file-document-outline" :width="13" :height="13" />
                    <span class="bubble-file-name">{{ file.name }}</span>
                  </span>
                </template>
              </div>
              <span v-if="msg.content" class="bubble-text">{{ msg.content }}</span>
            </div>
          </template>

          <template v-else>
            <div class="bot-avatar">
              <img class="badge-img" :src="whaleAvatar" alt=""/>
            </div>
            <div class="bot-content">
              <template v-if="msg.loading">
                <div class="bot-typing">
                  <span class="dot"></span><span class="dot"></span><span class="dot"></span>
                  <span class="typing-text">{{ $t('aiThinking') }}<template v-if="elapsed >= 3"> · {{ elapsed }}s</template></span>
                </div>
                <div v-if="elapsed >= 10" class="typing-hint">{{ $t('aiThinkingHint') }}</div>
              </template>

              <template v-else>
                <div v-if="msg.content" class="bot-reply" :class="msg.error ? 'is-error' : ''">{{ msg.content }}</div>

                <!-- 语音消息: 模型判断该发语音时, 后端已生成好音频, 这里直接播放/下载 -->
                <div v-for="(voice, vi) in voiceActions(msg)" :key="'voice-' + vi" class="voice-card"
                     :class="{ 'is-playing': voice.playing }" @click="toggleVoice(voice, $event)">
                  <template v-if="voice.audioKey">
                    <div class="voice-head">
                      <span class="voice-play">
                        <Icon :icon="voice.playing ? 'mdi:pause' : 'mdi:play'" :width="16" :height="16" />
                      </span>
                      <span class="voice-title">{{ $t('aiVoiceMessage') }}</span>
                      <span class="voice-time">{{ voiceDuration(voice) }}</span>
                      <a class="voice-dl" :href="voiceUrl(voice)" :download="voiceName(voice)" @click.stop>
                        <Icon icon="mdi:download" :width="15" :height="15" />
                      </a>
                    </div>
                    <audio :src="voiceUrl(voice)" preload="metadata"
                           @loadedmetadata="onVoiceMeta(voice, $event)"
                           @pause="onVoicePause(voice)" @ended="onVoicePause(voice)"></audio>
                  </template>
                  <div v-else class="voice-fail">{{ voice.audioError || $t('aiVoiceFail') }}</div>
                </div>

                <!-- 联网搜索失败时的降级提示 -->
                <div v-if="msg.searchFailed" class="search-fail">
                  <Icon icon="mdi:alert-outline" :width="15" :height="15" />
                  <span>{{ $t('aiSearchEmpty') }}</span>
                </div>

                <!-- 联网搜索的参考来源 -->
                <div v-if="msg.sources && msg.sources.length" class="source-card">
                  <div class="source-head">
                    <Icon icon="mdi:web" :width="15" :height="15" />
                    <span>{{ $t('aiSearchSources') }}</span>
                  </div>
                  <a v-for="(source, index) in msg.sources" :key="source.url" class="source-item"
                     :href="source.url" target="_blank" rel="noopener noreferrer">
                    <span class="source-index">{{ index + 1 }}</span>
                    <span class="source-title">{{ source.title }}</span>
                    <Icon class="source-link" icon="mdi:open-in-new" :width="13" :height="13" />
                  </a>
                </div>

                <!-- 操作计划 -->
                <div v-if="opActions(msg).length" class="plan-card">
                  <div class="plan-head">
                    <Icon icon="mdi:clipboard-list-outline" :width="16" :height="16" />
                    <span>{{ $t('aiPlanTitle') }}</span>
                  </div>

                  <div class="plan-actions">
                    <div v-for="(action, index) in opActions(msg)" :key="index" class="plan-action">
                      <div class="action-top">
                        <span class="action-icon" :class="action.type">
                          <Icon :icon="actionIcon(action.type)" :width="16" :height="16" />
                        </span>
                        <span class="action-name">{{ $t(actionLabel(action.type)) }}</span>
                        <span v-if="action.category" class="action-tag">{{ categoryName(action.category) }}</span>
                        <span class="action-count" :class="action.count ? '' : 'is-empty'">
                          {{ countText(action) }}
                        </span>
                      </div>
                      <div v-if="action.description" class="action-desc">{{ action.description }}</div>
                      <div v-if="action.limited" class="action-hint">{{ limitedText(action) }}</div>

                      <!--发信: 列出实际发件账号、收件人、主题与正文, 主人确认后才真正发出-->
                      <div v-if="action.type === 'sendMail'" class="action-mail">
                        <div class="mail-line">
                          <span class="mail-label">{{ $t('aiSendFrom') }}</span>
                          <span class="mail-value">{{ action.fromEmail }}</span>
                        </div>
                        <div class="mail-line">
                          <span class="mail-label">{{ $t('aiSendTo') }}</span>
                          <span class="mail-value">{{ (action.to || []).join('、') }}</span>
                        </div>
                        <div class="mail-line">
                          <span class="mail-label">{{ $t('aiSendSubject') }}</span>
                          <span class="mail-value">{{ action.subject || $t('noSubject') }}</span>
                        </div>
                        <div class="mail-preview">{{ action.content }}</div>
                        <div class="action-hint">{{ recipientText(action) }}</div>
                      </div>

                      <div v-if="action.samples && action.samples.length" class="action-samples">
                        <span class="samples-label">{{ $t('aiSamples') }}</span>
                        <div v-for="sample in action.samples" :key="sample.emailId || sample.email" class="sample-item">
                          <!--删除类操作列出的是具体账号地址, 邮件类列出主题与发件人-->
                          <template v-if="sample.emailId">
                            <span class="sample-subject">{{ sample.subject || $t('noSubject') }}</span>
                            <span class="sample-from">{{ sample.sendEmail }}</span>
                          </template>
                          <template v-else>
                            <span class="sample-subject">{{ sample.email }}</span>
                          </template>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div v-if="hasDelete(msg.plan)" class="plan-warn">
                    <Icon icon="mdi:alert-outline" :width="15" :height="15" />
                    <span>{{ $t('aiDeleteWarn') }}</span>
                  </div>

                  <div v-if="msg.status === 'pending'" class="plan-footer">
                    <el-button class="btn-ghost" @click="cancelPlan(msg)">{{ $t('aiCancel') }}</el-button>
                    <el-button type="primary" class="btn-run" @click="runPlan(msg)">
                      {{ $t('aiExecute') }}
                    </el-button>
                  </div>

                  <div v-else-if="msg.status === 'executing'" class="plan-footer">
                    <span class="running-text">{{ $t('aiExecuting') }}</span>
                  </div>
                </div>

                <!-- 执行结果 -->
                <div v-if="msg.results && msg.results.length" class="result-card">
                  <div class="result-head">
                    <Icon icon="mdi:check-decagram-outline" :width="16" :height="16" />
                    <span>{{ $t('aiResultTitle') }}</span>
                  </div>
                  <div v-for="(item, index) in msg.results" :key="index" class="result-item">
                    <div class="result-row">
                      <Icon :icon="item.success ? 'mdi:check-circle-outline' : 'mdi:alert-circle-outline'"
                            :width="15" :height="15" :class="item.success ? 'ok' : 'fail'" />
                      <span class="result-text">{{ resultText(item) }}</span>
                    </div>
                    <!--新增/删除的账号都以 items 返回, 新注册用户还会带上随机初始密码, 直接列出来方便保存-->
                    <div v-if="item.items && item.items.length" class="created-list">
                      <div v-for="row in item.items" :key="row.email" class="created-item">
                        <span class="created-email">{{ row.email }}</span>
                        <span v-if="row.password" class="created-pwd">{{ row.password }}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </template>
            </div>
          </template>
        </div>
      </div>
    </el-scrollbar>

    <!-- 已选附件预览: 图片显示缩略图, 文本文件显示文件名, 可逐个移除 -->
    <div v-if="attachments.length" class="attach-list">
      <div v-for="(file, index) in attachments" :key="file.key" class="attach-item">
        <img v-if="file.type === 'image'" class="attach-thumb" :src="file.dataUrl" alt=""/>
        <Icon v-else icon="mdi:file-document-outline" :width="15" :height="15" />
        <span class="attach-name">{{ file.name }}</span>
        <button class="attach-del" :title="$t('aiAttachRemove')" @click="removeAttachment(index)">
          <Icon icon="mdi:close" :width="13" :height="13" />
        </button>
      </div>
    </div>

    <div class="ai-input">
      <!-- 思考等级: 仅当当前模型支持档位调节时展示, 不支持的模型完全隐藏 -->
      <div class="thinking-tools" v-if="thinkingLevels.length">
        <el-popover placement="top-start" :width="188" trigger="click" popper-class="thinking-popover">
          <template #reference>
            <button class="thinking-btn" :title="$t('aiThinking')">
              <Icon icon="mdi:brain" :width="15" :height="15" />
              <span>{{ thinkingText(thinking) }}</span>
            </button>
          </template>

          <div class="thinking-set">
            <div class="set-title">{{ $t('aiThinking') }}</div>
            <button v-for="lv in thinkingLevels" :key="lv"
                    class="thinking-opt" :class="{active: thinking === lv}"
                    @click="setThinking(lv)">
              {{ thinkingText(lv) }}
            </button>
            <div class="set-tip">{{ $t('aiThinkingTip') }}</div>
          </div>
        </el-popover>
      </div>
      <div class="search-tools" :class="{ 'is-on': webSearch }">
        <button class="search-toggle" :title="$t(webSearch ? 'aiWebSearchOn' : 'aiWebSearchOff')"
                @click="webSearch = !webSearch">
          <Icon icon="mdi:web" :width="15" :height="15" />
          <span>{{ $t('aiWebSearch') }}</span>
        </button>
        <!-- 搜索来源设置: 多引擎可选, 选 searxng 时可填自定义实例地址 -->
        <el-popover placement="top-start" :width="272" trigger="click" popper-class="search-set-popover">
          <template #reference>
            <button class="search-caret" :title="$t('aiSearchSettings')">
              <Icon icon="mdi:cog-outline" :width="15" :height="15" />
            </button>
          </template>

          <div class="search-set">
            <div class="set-row">
              <span class="set-title">{{ $t('aiWebSearch') }}</span>
              <el-switch v-model="webSearch" size="small" />
            </div>

            <div class="set-label">{{ $t('aiSearchEngine') }}</div>
            <el-select v-model="searchEngine" size="small" class="set-select" @change="saveSearchPref">
              <el-option v-for="item in ENGINE_LIST" :key="item.value" :label="$t(item.label)" :value="item.value"/>
            </el-select>

            <template v-if="searchEngine === 'searxng'">
              <div class="set-label">{{ $t('aiSearchEndpoint') }}</div>
              <el-input v-model="searchEndpoint" size="small" placeholder="https://searx.example.com"
                        @change="saveSearchPref"/>
              <div class="set-tip">{{ $t('aiSearchEndpointTip') }}</div>
            </template>
            <div v-else class="set-tip">{{ $t('aiSearchEngineTip') }}</div>

            <!-- 语音音色: 填了 Fish Audio 的 reference_id 才会发语音 -->
            <div class="set-label">{{ $t('aiVoiceId') }}</div>
            <el-input v-model="voiceId" size="small" :placeholder="$t('aiVoiceIdPlaceholder')"
                      @change="saveVoicePref"/>
            <div class="set-tip">{{ $t('aiVoiceIdTip') }}</div>
          </div>
        </el-popover>
      </div>
      <!-- 附件入口: 支持图片与常见纯文本文件 -->
      <button class="attach-btn" :title="$t('aiAttach')" :disabled="loading" @click="pickFile">
        <Icon icon="mdi:paperclip" :width="17" :height="17" />
      </button>
      <input ref="fileRef" class="file-input" type="file" multiple
             accept="image/*,.txt,.md,.markdown,.json,.csv,.log,.yml,.yaml,.ini,.conf,.xml,.html,.css,.js,.ts,.py,.java,.go,.sql,.sh"
             @change="onFileChange"/>
      <el-input v-model="input" type="textarea" :rows="1" resize="none" :autosize="{minRows: 1, maxRows: 4}"
                :placeholder="$t('aiPlaceholder')" @keydown.enter.exact.prevent="onSend" />
      <el-button type="primary" class="send-btn" :disabled="loading || (!input.trim() && !attachments.length)" @click="onSend">
        <Icon icon="mdi:send" :width="18" :height="18" />
      </el-button>
    </div>
    </div><!-- /.ai-right -->

    <!-- AI 记忆与用户画像: 查看/增删爱蜜莉雅记住的长期信息 -->
    <el-drawer v-model="memoryVisible" :title="$t('aiMemoryTitle')" size="420px" class="memory-drawer">
      <div v-loading="memoryLoading" class="memory-panel">
        <div class="memory-desc">{{ $t('aiMemoryDesc') }}</div>

        <div class="memory-block">
          <div class="block-head">
            <span class="block-title">{{ $t('aiMemoryProfileTitle') }}</span>
            <el-button text size="small" class="block-edit" @click="editProfile">{{ $t('aiMemoryProfileEdit') }}</el-button>
          </div>
          <div v-if="memoryProfile" class="profile-text">{{ memoryProfile }}</div>
          <div v-else class="profile-empty">{{ $t('aiMemoryProfileEmpty') }}</div>
        </div>

        <div class="memory-block">
          <div class="block-head">
            <span class="block-title">{{ $t('aiMemoryListTitle') }}</span>
            <span class="block-count">{{ $t('aiMemoryCount', {count: memoryList.length}) }}</span>
          </div>

          <div v-if="memoryList.length" class="memory-list">
            <div v-for="item in memoryList" :key="item.id" class="memory-item">
              <div class="item-top">
                <span class="item-cat">{{ categoryText(item.category) }}</span>
                <span class="item-time">{{ item.createTime }}</span>
              </div>
              <div class="item-content">{{ item.content }}</div>
              <div class="item-actions">
                <button class="item-btn" @click="editMemory(item)">{{ $t('aiMemoryEdit') }}</button>
                <button class="item-btn is-danger" @click="removeMemory(item)">{{ $t('aiMemoryDelete') }}</button>
              </div>
            </div>
          </div>
          <div v-else class="memory-empty">{{ $t('aiMemoryEmpty') }}</div>

          <div class="memory-footer">
            <el-button size="small" type="primary" plain @click="addMemory">{{ $t('aiMemoryAdd') }}</el-button>
            <el-button size="small" type="danger" plain :disabled="!memoryList.length && !memoryProfile"
                       @click="clearMemory">{{ $t('aiMemoryClear') }}</el-button>
          </div>
        </div>
      </div>
    </el-drawer>

    <!-- 记忆条目新增/修改: sendFrom 类别会作为爱蜜莉雅的默认发件邮箱 -->
    <el-dialog v-model="editVisible" :title="editForm.id ? $t('aiMemoryEdit') : $t('aiMemoryAdd')"
               width="420px" append-to-body>
      <div class="edit-row">
        <span class="edit-label">{{ $t('aiMemoryCategory') }}</span>
        <el-select v-model="editForm.category" size="small" class="edit-select">
          <el-option v-for="cat in MEMORY_CATEGORIES" :key="cat.value" :label="$t(cat.label)" :value="cat.value"/>
        </el-select>
      </div>
      <el-input v-model="editForm.content" type="textarea" :rows="3" maxlength="300" show-word-limit
                :placeholder="$t('aiMemoryContentPlaceholder')"/>
      <template #footer>
        <el-button @click="editVisible = false">{{ $t('cancel') }}</el-button>
        <el-button type="primary" :loading="editLoading" @click="saveMemory">{{ $t('confirm') }}</el-button>
      </template>
    </el-dialog>

    <!-- AI 形象: 开关 + 模型自定义(添加/删除/切换), 关闭后对话页恢复全屏布局 -->
    <el-dialog v-model="live2dVisible" :title="$t('aiLive2dTitle')" width="460px" append-to-body class="live2d-dialog">
      <div class="live2d-panel">
        <div class="live2d-row">
          <div class="row-text">
            <div class="row-title">{{ $t('aiLive2dEnable') }}</div>
            <div class="row-desc">{{ $t('aiLive2dDesc') }}</div>
          </div>
          <el-switch v-model="live2d.enabled" @change="onLive2dToggle"/>
        </div>

        <div class="panel-label">{{ $t('aiLive2dModels') }}</div>
        <div v-if="live2d.models.length" class="model-list">
          <div v-for="item in live2d.models" :key="item.key" class="model-item"
               :class="{ active: item.key === live2d.current }" @click="selectLive2dModel(item)">
            <span class="model-dot"></span>
            <span class="model-name">{{ item.name }}</span>
            <span class="model-tag">{{ item.type === 'local' ? $t('aiLive2dLocalTag') : 'URL' }}</span>
            <button class="model-del" :title="$t('aiLive2dDelete')" @click.stop="removeLive2dModel(item)">
              <Icon icon="mdi:delete-outline" :width="16" :height="16"/>
            </button>
          </div>
        </div>
        <div v-else class="model-empty">{{ $t('aiLive2dEmpty') }}</div>

        <!-- 本地上传: 压缩包 / 整套文件夹 / 多选文件, 全部存本地, 断网也能用 -->
        <div class="add-box upload-box">
          <div class="panel-label">{{ $t('aiLive2dUpload') }}</div>
          <div class="upload-actions">
            <el-button size="small" :loading="uploadingModel" @click="fileInputRef?.click()">
              <Icon icon="mdi:folder-zip-outline" :width="15" :height="15"/>
              <span>{{ $t('aiLive2dUploadFiles') }}</span>
            </el-button>
            <el-button size="small" :loading="uploadingModel" @click="folderInputRef?.click()">
              <Icon icon="mdi:folder-open-outline" :width="15" :height="15"/>
              <span>{{ $t('aiLive2dUploadFolder') }}</span>
            </el-button>
          </div>
          <div class="upload-tip">{{ $t('aiLive2dUploadTip') }}</div>
          <input ref="fileInputRef" class="hidden-input" type="file" multiple
                 accept=".zip,.json,.moc,.moc3,.png,.jpg,.jpeg,.webp,.mtn,.wav,.mp3"
                 @change="onModelFilesChange"/>
          <input ref="folderInputRef" class="hidden-input" type="file" webkitdirectory multiple
                 @change="onModelFilesChange"/>
        </div>

        <div class="add-box">
          <div class="panel-label">{{ $t('aiLive2dAddTitle') }}</div>
          <el-input v-model="newModelName" size="small" maxlength="40" :placeholder="$t('aiLive2dName')"/>
          <el-input v-model="newModelUrl" size="small" :placeholder="$t('aiLive2dUrl')"/>
          <div class="panel-tip">{{ $t('aiLive2dUrlHint') }}</div>
          <el-button size="small" type="primary" plain @click="addLive2dModel">{{ $t('aiLive2dAdd') }}</el-button>
        </div>

        <div class="panel-tip">{{ $t('aiLive2dTip') }}</div>
      </div>
      <template #footer>
        <el-button @click="live2dVisible = false">{{ $t('aiLive2dDone') }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import {computed, defineOptions, nextTick, onActivated, onBeforeUnmount, onMounted, reactive, ref, watch} from "vue";
import {Icon} from "@iconify/vue";
import {ElMessage, ElMessageBox} from "element-plus";
import {
  aiAssistantExecute,
  aiAssistantPlan,
  aiChatClear,
  aiChatHistory,
  aiChatSave,
  aiMemoryClear,
  aiMemoryDetail,
  aiMemoryRemove,
  aiMemorySave,
  aiMemorySaveProfile,
  aiThinkingOptions
} from "@/request/ai.js";
import {useUserStore} from "@/store/user.js";
import i18n from "@/i18n/index.js";
import Live2DView from "./Live2DView.vue";
import {
  deleteLocalModel,
  detectModelCandidates,
  newLocalModelId,
  readUploadFiles,
  saveUploadedModel
} from "./live2dLocal.js";
//AI 助手形象: 侧边栏与对话页共用同一张头像(暂为鲸娘图片)
import whaleAvatar from "@/assets/whale-girl.png";

defineOptions({
  name: 'ai'
})

const {t} = i18n.global

const userStore = useUserStore()

//对话记录存服务端, 同一账号在不同浏览器/设备间同步
const MAX_STORED = 40

const scrollRef = ref(null)
const input = ref('')
const loading = ref(false)
const fileRef = ref(null)

//本轮待发送的附件: 图片压缩后转 base64 交给模型看图, 文本文件直接读文本并进提示词
const attachments = ref([])
const MAX_ATTACH = 3
const MAX_ATTACH_BYTES = 8 * 1024 * 1024
const MAX_IMAGE_EDGE = 1280
const MAX_TEXT_CHARS = 12000
//可以当纯文本读的扩展名, 避免把二进制文件读成乱码
const TEXT_EXT = ['txt', 'md', 'markdown', 'json', 'csv', 'log', 'yml', 'yaml', 'ini', 'conf', 'xml', 'html', 'css', 'js', 'ts', 'py', 'java', 'go', 'sql', 'sh']
const messages = ref([])
const elapsed = ref(0)

//AI 形象(Live2D): 偏好存本地; 模型支持远程 URL 与本地上传(压缩包/文件夹)
const LIVE2D_KEY = 'ai_live2d_v2'
const LEGACY_KEY = 'ai_live2d_v1'
const live2dVisible = ref(false)
const live2d = reactive({enabled: false, models: [], current: ''})
const live2dError = ref('')
const newModelName = ref('')
const newModelUrl = ref('')
const uploadingModel = ref(false)
const fileInputRef = ref(null)
const folderInputRef = ref(null)
loadLive2dPref()

//对话驱动形象: 思考时显示"加载", 回答成功按内容给个好脸色, 出错流冷汗
const live2dRef = ref(null)
const HAPPY_STATES = ['＞＜', '爱心眼', '兔牙', '脸红', '屑屑眼']
const SAD_STATES = ['流冷汗', '黑脸']

function live2dHold(name) {
  const view = live2dRef.value
  if (view && view.hasState(name)) view.hold(name)
}

function live2dReact(candidates) {
  const view = live2dRef.value
  if (!view) return
  const pool = candidates.filter(name => view.hasState(name))
  if (!pool.length) return
  view.react(pool[Math.floor(Math.random() * pool.length)])
}

function live2dClear() {
  if (live2dRef.value) live2dRef.value.clear()
}

const currentLive2d = computed(() => live2d.models.find(item => item.key === live2d.current) || live2d.models[0] || null)
//关闭开关或没有可用模型时, 侧栏整体不渲染, 对话页回到原来的全屏布局
const live2dShown = computed(() => live2d.enabled && !!currentLive2d.value)

function normalizeModel(item) {
  if (!item || typeof item.name !== 'string') return null
  if (item.type === 'local' && typeof item.id === 'string') {
    return {key: 'local:' + item.id, type: 'local', name: item.name, id: item.id}
  }
  if (typeof item.url === 'string' && item.url) {
    return {key: 'url:' + item.url, type: 'url', name: item.name, url: item.url}
  }
  return null
}

function loadLive2dPref() {
  let raw = null
  try {
    raw = JSON.parse(localStorage.getItem(LIVE2D_KEY) || 'null')
  } catch (e) {
    raw = null
  }
  //旧版本只支持 URL 模型, 这里做一次结构迁移
  if (!raw) {
    try {
      const legacy = JSON.parse(localStorage.getItem(LEGACY_KEY) || 'null')
      if (legacy && Array.isArray(legacy.models)) {
        legacy.models = legacy.models.map(item => item && item.url
          ? {type: 'url', name: item.name, url: item.url}
          : null).filter(Boolean)
        legacy.current = legacy.current ? 'url:' + legacy.current : ''
        raw = legacy
      }
    } catch (e) {
      raw = null
    }
  }
  if (!raw || !Array.isArray(raw.models)) return

  live2d.models = raw.models.map(normalizeModel).filter(Boolean)
  live2d.current = raw.current || live2d.models[0]?.key || ''
  if (!live2d.models.some(item => item.key === live2d.current)) {
    live2d.current = live2d.models[0]?.key || ''
  }
  live2d.enabled = !!raw.enabled && live2d.models.length > 0
  saveLive2dPref()
}

function saveLive2dPref() {
  try {
    localStorage.setItem(LIVE2D_KEY, JSON.stringify({
      enabled: live2d.enabled,
      models: live2d.models,
      current: live2d.current,
    }))
  } catch (e) {
    //隐私模式下写不进 localStorage, 只影响下次打开时的记忆
  }
}

function selectLive2dModel(item) {
  live2d.current = item.key
  live2dError.value = ''
  saveLive2dPref()
}

function onLive2dToggle() {
  if (live2d.enabled && !live2d.models.length) {
    live2d.enabled = false
    ElMessage({message: t('aiLive2dNoModel'), type: 'warning', plain: true, grouping: true})
  }
  saveLive2dPref()
}

function addLive2dModel() {
  const name = newModelName.value.trim()
  const url = newModelUrl.value.trim()
  if (!name) {
    ElMessage({message: t('aiLive2dNameEmpty'), type: 'warning', plain: true, grouping: true})
    return
  }
  if (!/\.model(3)?\.json($|\?)/i.test(url)) {
    ElMessage({message: t('aiLive2dUrlInvalid'), type: 'warning', plain: true, grouping: true})
    return
  }
  if (live2d.models.some(item => item.url === url)) {
    ElMessage({message: t('aiLive2dExist'), type: 'warning', plain: true, grouping: true})
    return
  }
  live2d.models.push({key: 'url:' + url, type: 'url', name, url})
  live2d.current = 'url:' + url
  live2dError.value = ''
  newModelName.value = ''
  newModelUrl.value = ''
  live2d.enabled = true
  saveLive2dPref()
  ElMessage({message: t('aiLive2dAdded'), type: 'success', plain: true, grouping: true})
}

function guessModelName(files, candidate) {
  if (files.length === 1 && /\.zip$/i.test(files[0].name)) {
    return files[0].name.replace(/\.zip$/i, '').slice(0, 40)
  }
  const relative = files.find(file => file.webkitRelativePath)?.webkitRelativePath
  if (relative) return relative.split('/')[0].slice(0, 40)
  const path = candidate.entry.path
  if (path.includes('/')) return path.split('/')[0].slice(0, 40)
  return path.replace(/\.model(3)?\.json$/i, '').slice(0, 40) || '本地模型'
}

async function onModelFilesChange(event) {
  const input = event.target
  const files = Array.from(input.files || [])
  //清空 input, 方便再次选择同一个文件
  input.value = ''
  if (!files.length) return

  uploadingModel.value = true
  try {
    const entries = await readUploadFiles(files)
    const candidates = detectModelCandidates(entries)
    if (!candidates.length) {
      ElMessage({message: t('aiLive2dNoModelFile'), type: 'warning', plain: true, grouping: true})
      return
    }
    const candidate = candidates[0]
    const name = newModelName.value.trim() || guessModelName(files, candidate)
    const id = newLocalModelId()
    await saveUploadedModel({id, name, entries, candidate})

    const item = {key: 'local:' + id, type: 'local', name, id}
    live2d.models.push(item)
    live2d.current = item.key
    live2d.enabled = true
    live2dError.value = ''
    newModelName.value = ''
    saveLive2dPref()
    ElMessage({message: t('aiLive2dUploaded'), type: 'success', plain: true, grouping: true})
  } catch (e) {
    const code = e && e.code
    let message = t('aiLive2dUploadFail')
    if (code === 'NO_MODEL') message = t('aiLive2dNoModelFile')
    else if (code === 'MISSING_FILES') message = t('aiLive2dMissingFiles') + (e.message || '')
    else if (code === 'TOO_LARGE') message = t('aiLive2dTooLarge')
    else if (code === 'QUOTA') message = t('aiLive2dQuota')
    else if (code === 'ZIP_INVALID') message = t('aiLive2dZipInvalid')
    ElMessage({message, type: 'error', plain: true, grouping: true})
    console.warn('[live2d] upload failed', e)
  } finally {
    uploadingModel.value = false
  }
}

function removeLive2dModel(item) {
  const index = live2d.models.findIndex(model => model.key === item.key)
  if (index < 0) return
  live2d.models.splice(index, 1)
  if (item.type === 'local' && item.id) {
    deleteLocalModel(item.id).catch(e => console.warn('[live2d] delete local model failed', e))
  }
  if (live2d.current === item.key) {
    live2d.current = live2d.models[0]?.key || ''
  }
  if (!live2d.models.length) live2d.enabled = false
  live2dError.value = ''
  saveLive2dPref()
}

function onLive2dError(message) {
  live2dError.value = message || t('aiLive2dLoadFail')
}

//AI 记忆面板: 画像 + 记忆条目, 打开时拉取
const memoryVisible = ref(false)
const memoryLoading = ref(false)
const memoryProfile = ref('')
const memoryList = ref([])
//新增/修改记忆的表单, id 为 0 表示新增
const editVisible = ref(false)
const editLoading = ref(false)
const editForm = reactive({id: 0, category: 'fact', content: ''})

//与后端 ai-memory-service 的类别保持一致
const MEMORY_CATEGORIES = [
  {value: 'fact', label: 'aiMemoryCatFact'},
  {value: 'preference', label: 'aiMemoryCatPreference'},
  {value: 'identity', label: 'aiMemoryCatIdentity'},
  {value: 'contact', label: 'aiMemoryCatContact'},
  {value: 'sendFrom', label: 'aiMemoryCatSendFrom'},
  {value: 'other', label: 'aiMemoryCatOther'},
]
//联网搜索开关, 开启后本次提问会先联网检索再作答
const webSearch = ref(false)

//联网搜索引擎选项: auto 走后端默认链, searxng 需要用户填自定义实例地址
const ENGINE_LIST = [
  {value: 'auto', label: 'aiSearchEngineAuto'},
  {value: 'duckduckgo', label: 'aiSearchEngineDdg'},
  {value: 'bing', label: 'aiSearchEngineBing'},
  {value: 'baidu', label: 'aiSearchEngineBaidu'},
  {value: 'mojeek', label: 'aiSearchEngineMojeek'},
  {value: 'searxng', label: 'aiSearchEngineCustom'},
]

//搜索来源是设备级偏好, 与用户无关, 单独存一个 key
const SEARCH_PREF_KEY = 'ai_search_pref'
const searchPref = loadSearchPref()
const searchEngine = ref(searchPref.engine)
const searchEndpoint = ref(searchPref.endpoint)

function loadSearchPref() {
  try {
    const raw = localStorage.getItem(SEARCH_PREF_KEY)
    const data = raw ? JSON.parse(raw) : {}
    return {
      engine: ENGINE_LIST.some(item => item.value === data.engine) ? data.engine : 'auto',
      endpoint: typeof data.endpoint === 'string' ? data.endpoint : ''
    }
  } catch (e) {
    return {engine: 'auto', endpoint: ''}
  }
}

function saveSearchPref() {
  try {
    localStorage.setItem(SEARCH_PREF_KEY, JSON.stringify({
      engine: searchEngine.value,
      endpoint: searchEndpoint.value.trim()
    }))
  } catch (e) {
    //忽略隐私模式/超出配额导致的写入失败
  }
}

//语音音色: Fish Audio 声音页里的 reference_id, 按设备保存; 留空时不会发语音
const VOICE_KEY = 'ai_voice_id'
const voiceId = ref(loadVoiceId())

function loadVoiceId() {
  try {
    return String(localStorage.getItem(VOICE_KEY) || '').trim()
  } catch (e) {
    return ''
  }
}

function saveVoicePref() {
  const value = voiceId.value.trim()
  voiceId.value = value
  try {
    localStorage.setItem(VOICE_KEY, value)
  } catch (e) {
    //忽略隐私模式/超出配额导致的写入失败
  }
}

//思考等级: 后端确认当前模型支持才展示入口; 选择结果按设备保存, 换模型后若档位不合法自动回落
const THINKING_KEY = 'ai_thinking_level'
const THINKING_LABELS = {off: 'aiThinkingOff', low: 'aiThinkingLow', medium: 'aiThinkingMedium', high: 'aiThinkingHigh'}
const thinkingType = ref('')
const thinkingLevels = ref([])
const thinking = ref(loadThinkingLevel())

function loadThinkingLevel() {
  try {
    const raw = localStorage.getItem(THINKING_KEY)
    return ['off', 'low', 'medium', 'high'].includes(raw) ? raw : 'off'
  } catch (e) {
    return 'off'
  }
}

//toggle 型模型只有开/关两档, 高档位显示成"开启"更准确
function thinkingText(level) {
  return t(thinkingType.value === 'toggle' && level === 'high' ? 'aiThinkingOn' : (THINKING_LABELS[level] || 'aiThinkingOff'))
}

function setThinking(level) {
  thinking.value = level
  try {
    localStorage.setItem(THINKING_KEY, level)
  } catch (e) {
    //忽略写入失败
  }
}

async function loadThinking() {
  try {
    const data = await aiThinkingOptions()
    if (!data?.supported || !data.levels?.length) return
    thinkingType.value = data.type || ''
    thinkingLevels.value = data.levels
    if (!data.levels.includes(thinking.value)) {
      thinking.value = data.levels[0]
    }
  } catch (e) {
    //拿不到能力信息时静默隐藏入口, 不打扰正常对话
  }
}

//消息 id 需在同一用户下全局唯一: 多设备各自生成, 用随机串避免 id 冲突
function newMsgId() {
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10)
}

let timerId = null
//初次从服务端拉取期间不触发回写, 避免把刚读到的记录再存一遍
let hydrating = true
let saveTimer = null
//首次拉取完成前, 切回页面不需要重复请求
let historyLoaded = false
let loadingHistory = false
//记录每条消息上次提交时的内容快照, 只把真的变了的消息写给服务端
const savedSnapshot = new Map()

//附件只留文件名/类型: 图片 base64 太大且不需要长期保存
function stripAttachments(files) {
  return files ? files.map(({key, type, name}) => ({key, type, name})) : undefined
}

function snapshotOf(item) {
  return JSON.stringify({
    role: item.role,
    content: item.content || '',
    plan: item.plan || null,
    status: item.status || null,
    results: item.results || null,
    error: item.error || null,
    sources: item.sources || null,
    searchFailed: !!item.searchFailed,
    attachments: stripAttachments(item.attachments) || null
  })
}

//消息 id 前缀是生成时间(36 进制), 用于把本地新增消息排到服务端记录之后
function messageTime(item) {
  const prefix = String(item?.id || '').split('-')[0]
  const value = parseInt(prefix, 36)
  return Number.isFinite(value) ? value : 0
}

//服务端记录为准, 本地正在请求中或尚未保存的改动优先, 本地独有的追加在末尾
function mergeMessages(local, remote, dirtyIds) {
  const merged = []
  const seen = new Set()

  for (const item of remote) {
    const mine = local.find(entry => entry.id === item.id)
    //本地有未提交的改动时不能被服务端旧快照覆盖, 否则改动会永久丢失
    merged.push(mine && (mine.loading || dirtyIds.has(item.id)) ? mine : item)
    seen.add(item.id)
  }

  const extras = local
    .filter(item => !seen.has(item.id))
    .sort((a, b) => messageTime(a) - messageTime(b))

  return [...merged, ...extras].slice(-MAX_STORED)
}

function collectDirty() {
  return messages.value
    .slice(-MAX_STORED)
    .filter(item => savedSnapshot.get(item.id) !== snapshotOf(item))
    .map(item => ({
      id: item.id,
      role: item.role,
      content: item.content,
      plan: item.plan,
      status: item.status,
      results: item.results,
      error: item.error,
      sources: item.sources,
      searchFailed: item.searchFailed,
      attachments: stripAttachments(item.attachments)
    }))
}

//只提交变化的消息, 避免把旧快照整段覆盖到服务端较新的记录上
async function flushSave() {
  const dirty = collectDirty()

  if (!dirty.length) {
    return
  }

  await aiChatSave(dirty)
  dirty.forEach(item => savedSnapshot.set(item.id, snapshotOf(item)))
}

//改动频繁(追加/状态变化), 合并成一次提交
function scheduleSave() {
  if (hydrating) {
    return
  }

  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    flushSave().catch(() => {
      //保存失败不影响本地使用, 下次改动会再尝试
    })
  }, 600)
}

watch(messages, scheduleSave, {deep: true})

//从服务端拉取该账号的对话并按 id 合并, 实现跨设备同步
async function loadMessages({ migrate = true } = {}) {
  if (loadingHistory) {
    return
  }

  loadingHistory = true

  try {
    const data = await aiChatHistory()
    const list = Array.isArray(data?.messages) ? data.messages : []

    //服务端还没有记录, 但本浏览器存在旧版本地记录时, 一次性搬上去, 避免老用户历史丢失
    if (!list.length && migrate) {
      const legacy = takeLegacyMessages()

      if (legacy.length) {
        messages.value = legacy
        await flushSave().catch(() => {})
        return
      }
    }

    //先记下本地尚未提交的改动, 合并时保留它们, 避免被服务端旧记录覆盖后不再回写
    const dirtyIds = new Set(
      messages.value
        .filter(item => savedSnapshot.get(item.id) !== snapshotOf(item))
        .map(item => item.id)
    )
    messages.value = mergeMessages(messages.value, list, dirtyIds)
    //服务端已存且没有被本地改动覆盖的内容不必再回写
    list.forEach(item => {
      if (!dirtyIds.has(item.id)) savedSnapshot.set(item.id, snapshotOf(item))
    })
  } catch (e) {
    //拉取失败保持当前对话, 不影响页面使用
  } finally {
    loadingHistory = false
    hydrating = false
    historyLoaded = true
    scrollToBottom()
  }
}

//keep-alive 与 PWA 都不会重新挂载页面, 切回前台时补拉一次才能看到别的设备的新消息
function refreshFromServer() {
  loadMessages({ migrate: false })
}

function handleVisibility() {
  if (document.visibilityState === 'visible' && historyLoaded) {
    refreshFromServer()
  }
}

//旧版本对话记在 localStorage, 读取后即删除, 只用于搬运一次
function takeLegacyMessages() {
  try {
    const key = 'ai_assistant_chat_' + (userStore.user?.email || 'anonymous')
    const raw = localStorage.getItem(key)

    if (!raw) {
      return []
    }

    localStorage.removeItem(key)
    const list = JSON.parse(raw)

    if (!Array.isArray(list)) {
      return []
    }

    return list.map(item => ({
      ...item,
      loading: false,
      status: item.status === 'executing' ? 'pending' : item.status
    }))
  } catch (e) {
    return []
  }
}

function startTimer() {
  stopTimer()
  elapsed.value = 0
  timerId = setInterval(() => {
    elapsed.value++
  }, 1000)
}

function stopTimer() {
  if (timerId) {
    clearInterval(timerId)
    timerId = null
  }
}

//进入页面即拉取服务端对话, 同时确认当前模型是否支持调节思考等级
onMounted(() => {
  loadMessages()
  loadThinking()
  document.addEventListener('visibilitychange', handleVisibility)
})

//keep-alive 缓存下切回本页不会重新挂载, 这里补拉才能拿到别的设备刚写的新消息
onActivated(() => {
  if (historyLoaded) {
    refreshFromServer()
  }
})

onBeforeUnmount(() => {
  stopTimer()
  document.removeEventListener('visibilitychange', handleVisibility)
  //离开前把尚未落库的改动补存一次
  if (saveTimer) {
    clearTimeout(saveTimer)
    saveTimer = null
    if (!hydrating) {
      flushSave().catch(() => {})
    }
  }
})

function errorText(e) {
  //ECONNABORTED 是前端主动超时, 换成更好理解的中文提示
  if (e?.code === 'ECONNABORTED' || /timeout|超时/i.test(e?.message || '')) {
    return t('aiTimeout')
  }
  return e?.response?.data?.message || e?.message || t('reqFailErrorMsg')
}

const presets = [
  {key: 'uncategorized', icon: 'mdi:folder-move-outline', label: 'aiPresetUncategorized', prompt: 'aiPresetUncategorizedPrompt'},
  {key: 'promo', icon: 'mdi:tag-remove-outline', label: 'aiPresetDeletePromo', prompt: 'aiPresetDeletePromoPrompt'},
  {key: 'notice', icon: 'mdi:email-open-outline', label: 'aiPresetReadNotice', prompt: 'aiPresetReadNoticePrompt'},
  {key: 'summary', icon: 'mdi:text-box-search-outline', label: 'aiPresetSummary', prompt: 'aiPresetSummaryPrompt'},
  //这几个要自己填数量或关键词, 所以只把模板填进输入框, 不直接提交
  {key: 'addEmails', icon: 'mdi:email-plus-outline', label: 'aiPresetAddEmails', prompt: 'aiPresetAddEmailsPrompt', fill: true},
  {key: 'registerUsers', icon: 'mdi:account-multiple-plus-outline', label: 'aiPresetRegisterUsers', prompt: 'aiPresetRegisterUsersPrompt', fill: true, perm: 'user:add'},
  {key: 'deleteEmails', icon: 'mdi:email-minus-outline', label: 'aiPresetDeleteEmails', prompt: 'aiPresetDeleteEmailsPrompt', fill: true, danger: true, perm: 'account:delete'},
  {key: 'deleteUsers', icon: 'mdi:account-multiple-minus-outline', label: 'aiPresetDeleteUsers', prompt: 'aiPresetDeleteUsersPrompt', fill: true, danger: true, perm: 'user:delete'},
  //发信必须自己填收件人, 所以只把模板填进输入框
  {key: 'sendMail', icon: 'mdi:send-outline', label: 'aiPresetSendMail', prompt: 'aiPresetSendMailPrompt', fill: true},
]

//注册/删除用户、删除邮箱都有对应权限要求, 与后端判定一致, 没权限就不显示对应预设
function hasPerm(key) {
  const keys = userStore.user?.permKeys || []
  return keys.includes('*') || keys.includes(key)
}

const presetList = computed(() => presets.filter(item => !item.perm || hasPerm(item.perm)))

const CATEGORY_LABEL = {
  1: 'categoryAccount',
  2: 'categoryNotice',
  3: 'categoryBill',
  4: 'categoryPromotion',
  5: 'categoryOther',
}

const ACTION_LABEL = {
  delete: 'aiTypeDelete',
  categorize: 'aiTypeCategorize',
  markRead: 'aiTypeMarkRead',
  star: 'aiTypeStar',
  autoCategorize: 'aiTypeAutoCategorize',
  addEmails: 'aiTypeAddEmails',
  registerUsers: 'aiTypeRegisterUsers',
  deleteEmails: 'aiTypeDeleteEmails',
  deleteUsers: 'aiTypeDeleteUsers',
  sendMail: 'aiTypeSendMail',
}

const ACTION_ICON = {
  delete: 'mdi:trash-can-outline',
  categorize: 'mdi:folder-move-outline',
  markRead: 'mdi:email-open-outline',
  star: 'mdi:star-outline',
  autoCategorize: 'mdi:auto-fix',
  addEmails: 'mdi:email-plus-outline',
  registerUsers: 'mdi:account-multiple-plus-outline',
  deleteEmails: 'mdi:email-minus-outline',
  deleteUsers: 'mdi:account-multiple-minus-outline',
  sendMail: 'mdi:send-outline',
}

//这两个是按数量创建账号, 与按邮件封数统计的操作文案不同
const BULK_TYPES = ['addEmails', 'registerUsers']
//这两个是按账号个数删除, 文案用"删除"而不是"影响"
const DELETE_TARGET_TYPES = ['deleteEmails', 'deleteUsers']

function isBulk(type) {
  return BULK_TYPES.includes(type)
}

function isDeleteTarget(type) {
  return DELETE_TARGET_TYPES.includes(type)
}

function actionLabel(type) {
  return ACTION_LABEL[type] || 'aiPlanTitle'
}

function actionIcon(type) {
  return ACTION_ICON[type] || 'mdi:cog-outline'
}

function categoryName(category) {
  return t(CATEGORY_LABEL[category] || 'categoryOther')
}

function hasDelete(plan) {
  return plan.some(action => action.type === 'delete' || isDeleteTarget(action.type))
}

//发语音不是待执行的邮件操作: 从计划里拆出来, 单独作为语音消息展示
function isVoiceAction(action) {
  return action && action.type === 'sendVoice'
}

function opActions(msg) {
  return (msg.plan || []).filter(action => !isVoiceAction(action))
}

function voiceActions(msg) {
  return (msg.plan || []).filter(action => isVoiceAction(action))
}

//音频存在对象存储, /oss/ 由 worker 直接流式返回, 同源可直接播放
function voiceUrl(action) {
  return action && action.audioKey ? '/oss/' + action.audioKey : ''
}

function voiceName(action) {
  const label = String(action.text || '语音').slice(0, 10).replace(/[\\/:*?"<>|]/g, '')
  return `爱蜜莉雅-${label || '语音'}.mp3`
}

//同一时间只放一条, 点整块卡片即可播放/暂停
let currentVoiceAudio = null

function toggleVoice(voice, event) {
  const el = event.currentTarget && event.currentTarget.querySelector('audio')
  if (!el) return
  if (el.paused) {
    if (currentVoiceAudio && currentVoiceAudio !== el) currentVoiceAudio.pause()
    currentVoiceAudio = el
    voice.playing = true
    el.play().catch(() => { voice.playing = false })
  } else {
    el.pause()
  }
}

function onVoiceMeta(voice, event) {
  const duration = event.target.duration
  if (isFinite(duration) && duration > 0) voice.duration = Math.round(duration)
}

function onVoicePause(voice) {
  voice.playing = false
}

function voiceDuration(voice) {
  return voice.duration ? voice.duration + 's' : '--'
}

//发信发出去就收不回来, 执行前也要再确认一次
function hasSendMail(plan) {
  return plan.some(action => action.type === 'sendMail')
}

//发信审查给出的收件人身份, 让主人在确认前就看清楚这封信是发给谁的
function recipientText(action) {
  return action.recipientType === 'personal' ? t('aiSendRecipientPersonal') : t('aiSendRecipientOrg')
}

function resultText(item) {
  const name = t(actionLabel(item.type))
  if (!item.success) {
    return `${name} · ${item.message || t('aiSkipped')}`
  }
  if (item.type === 'sendMail') {
    return `${name} · ${t('aiSent')}`
  }
  if (isBulk(item.type)) {
    return `${name} · ${t('aiCreated', {count: item.count})}`
  }
  if (isDeleteTarget(item.type)) {
    return `${name} · ${t('aiDeleted', {count: item.count})}`
  }
  return `${name} · ${t('aiAffected', {count: item.count})}`
}

function countText(action) {
  if (action.type === 'sendMail') {
    return t('aiSendRecipientCount', {count: (action.to || []).length})
  }
  if (isBulk(action.type)) {
    //批量创建没有"匹配"的概念, 直接显示将要创建的数量
    return t('aiCreateCount', {count: action.count || 0})
  }
  if (isDeleteTarget(action.type)) {
    return action.count ? t('aiDeleteCount', {count: action.count}) : t('aiNoMatch')
  }
  return action.count ? t('aiMatchCount', {count: action.count}) : t('aiNoMatch')
}

function limitedText(action) {
  if (isBulk(action.type)) {
    return t('aiCreateLimited')
  }
  if (isDeleteTarget(action.type)) {
    return t('aiDeleteLimited')
  }
  return t('aiLimited')
}

function scrollToBottom() {
  nextTick(() => {
    const wrap = scrollRef.value?.wrapRef
    if (wrap) {
      wrap.scrollTop = wrap.scrollHeight
    }
  })
}

function usePreset(preset) {
  //需要自己填数量的预设只把模板填进输入框, 用户改完数量再发送
  if (preset.fill) {
    input.value = t(preset.prompt)
    return
  }
  submit(t(preset.prompt))
}

function pickFile() {
  fileRef.value?.click()
}

function removeAttachment(index) {
  attachments.value.splice(index, 1)
}

//图片压到最长边 1280 再转 jpeg base64, 控制请求体积
function shrinkImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const image = new Image()
      image.onload = () => {
        const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(image.width, image.height, 1))
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(image.width * scale))
        canvas.height = Math.max(1, Math.round(image.height * scale))
        const ctx = canvas.getContext('2d')
        //透明图铺白底, 否则转 jpeg 后透明区域会变黑
        ctx.fillStyle = '#fff'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', 0.82))
      }
      image.onerror = reject
      image.src = reader.result
    }
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

function isTextFile(file) {
  if (file.type.startsWith('text/')) {
    return true
  }
  if (/^application\/(json|xml|x-yaml|javascript)/.test(file.type)) {
    return true
  }
  const ext = (file.name.split('.').pop() || '').toLowerCase()
  return TEXT_EXT.includes(ext)
}

async function readAttachment(file) {
  if (file.size > MAX_ATTACH_BYTES) {
    ElMessage({message: t('aiAttachTooLarge'), type: 'warning', plain: true, grouping: true})
    return null
  }

  const key = `${Date.now()}_${file.name}`

  if (file.type.startsWith('image/')) {
    return {key, type: 'image', name: file.name, dataUrl: await shrinkImage(file)}
  }

  if (!isTextFile(file)) {
    ElMessage({message: t('aiAttachUnsupported'), type: 'warning', plain: true, grouping: true})
    return null
  }

  return {key, type: 'text', name: file.name, content: (await file.text()).slice(0, MAX_TEXT_CHARS)}
}

async function onFileChange(e) {
  const files = Array.from(e.target.files || [])
  //清空 value, 否则连续选同一个文件不会再触发 change
  e.target.value = ''

  for (const file of files) {
    if (attachments.value.length >= MAX_ATTACH) {
      ElMessage({message: t('aiAttachLimit'), type: 'warning', plain: true, grouping: true})
      break
    }

    try {
      const item = await readAttachment(file)
      if (item) {
        attachments.value.push(item)
      }
    } catch (err) {
      ElMessage({message: t('aiAttachFail'), type: 'error', plain: true, grouping: true})
    }
  }
}

function onSend() {
  if (loading.value) {
    return
  }
  const text = input.value.trim()
  const files = attachments.value.slice()
  //只传附件不写文字也允许发送
  if (!text && !files.length) {
    return
  }
  input.value = ''
  attachments.value = []
  submit(text, files)
}

//取最近几轮纯文本对话作为上下文, 让普通聊天能记住前文
function buildHistory() {
  return messages.value
    .filter(msg => !msg.loading && msg.content)
    .slice(-10)
    .map(msg => ({role: msg.role === 'user' ? 'user' : 'assistant', content: String(msg.content)}))
}

async function submit(text, files = []) {
  if (loading.value) {
    return
  }

  //上下文要在推入本轮消息之前取, 否则会把当前提问重复带进去
  const history = buildHistory()
  const useSearch = webSearch.value

  //顺手落盘一次搜索偏好, 避免用户填了地址没失焦就直接发送
  if (useSearch) {
    saveSearchPref()
  }
  saveVoicePref()

  messages.value.push({id: newMsgId(), role: 'user', content: text, attachments: files.length ? files : undefined})
  //必须是响应式对象, 否则请求回来后直接改 bot.xxx 不会触发视图更新和持久化 watch
  const bot = reactive({id: newMsgId(), role: 'assistant', content: '', loading: true})
  messages.value.push(bot)
  loading.value = true
  startTimer()
  scrollToBottom()
  //思考期间一直保持"加载"状态
  live2dHold('加载')

  try {
    const data = await aiAssistantPlan(text, history, useSearch, searchEngine.value, searchEndpoint.value.trim(), files, thinking.value, voiceId.value)
    bot.loading = false
    bot.content = data?.reply || ''
    bot.plan = data?.actions || []
    bot.sources = data?.sources || []
    bot.searchFailed = !!data?.searchFailed
    //语音消息已经生成好了, 只有真正的邮件操作才需要确认执行
    const ops = opActions(bot)
    bot.status = ops.length ? 'pending' : 'done'
    //有操作计划时戴单片眼镜装懂, 普通回答换个好脸色
    if (ops.length) {
      live2dHold('单片眼镜')
    } else {
      live2dReact(HAPPY_STATES)
    }
  } catch (e) {
    bot.loading = false
    bot.error = true
    bot.content = errorText(e)
    live2dReact(SAD_STATES)
  } finally {
    stopTimer()
    loading.value = false
    scrollToBottom()
  }
}

async function runPlan(msg) {
  if (msg.status !== 'pending') {
    return
  }

  //删除与发信都不可撤回, 执行前再确认一次
  if (hasDelete(msg.plan) || hasSendMail(msg.plan)) {
    const sendMail = hasSendMail(msg.plan)

    try {
      await ElMessageBox.confirm(
        sendMail ? t('aiSendConfirm') : t('aiDeleteConfirm'),
        sendMail ? t('aiSendConfirmTitle') : t('aiDeleteConfirmTitle'),
        {
          confirmButtonText: t('aiExecute'),
          cancelButtonText: t('cancel'),
          type: 'warning',
        }
      )
    } catch (e) {
      return
    }
  }

  const actions = opActions(msg).map(action => ({
    type: action.type,
    category: action.category,
    count: action.count,
    prefix: action.prefix,
    keyword: action.keyword,
    status: action.status,
    description: action.description,
    filter: action.filter,
    //发信要把收件人、主题、正文和审查凭证原样带回后端, 凭证对不上就不会发出去
    to: action.to,
    subject: action.subject,
    content: action.content,
    ticket: action.ticket,
  }))

  msg.status = 'executing'
  scrollToBottom()
  live2dHold('加载')

  try {
    const data = await aiAssistantExecute(actions)
    msg.results = data?.results || []
    msg.status = 'done'
    live2dReact(HAPPY_STATES)
  } catch (e) {
    msg.status = 'pending'
    live2dReact(SAD_STATES)
    ElMessage({message: e?.message || t('reqFailErrorMsg'), type: 'error', plain: true, grouping: true})
  }
  scrollToBottom()
}

function cancelPlan(msg) {
  msg.status = 'done'
  //取消的只是待执行的邮件操作, 已经生成好的语音消息保留
  msg.plan = voiceActions(msg)
}

function clearConversation() {
  ElMessageBox.confirm(t('aiClearConfirm'), t('aiClear'), {
    confirmButtonText: t('confirm'),
    cancelButtonText: t('cancel'),
    type: 'warning',
  }).then(() => {
    messages.value = []
    live2dClear()
    //清掉快照, 否则刚删的消息会被判定为"已存"而不再回写
    savedSnapshot.clear()
    //同时清掉服务端记录, 否则换设备会重新拉回旧对话
    aiChatClear().catch(() => {
    })
  }).catch(() => {
  })
}

function categoryText(category) {
  const hit = MEMORY_CATEGORIES.find(item => item.value === category)
  return t(hit ? hit.label : 'aiMemoryCatOther')
}

function openMemory() {
  memoryVisible.value = true
  loadMemory()
}

async function loadMemory() {
  memoryLoading.value = true
  try {
    const data = await aiMemoryDetail()
    memoryProfile.value = data?.profile || ''
    memoryList.value = data?.memories || []
  } catch (e) {
    //错误提示已由 axios 拦截器统一处理
  } finally {
    memoryLoading.value = false
  }
}

function addMemory() {
  editForm.id = 0
  editForm.category = 'fact'
  editForm.content = ''
  editVisible.value = true
}

function editMemory(item) {
  editForm.id = item.id
  editForm.category = item.category || 'fact'
  editForm.content = item.content || ''
  editVisible.value = true
}

async function saveMemory() {
  const content = editForm.content.trim()
  if (!content) {
    ElMessage({message: t('aiMemoryEmpty'), type: 'warning', plain: true, grouping: true})
    return
  }
  editLoading.value = true
  try {
    await aiMemorySave({id: editForm.id || undefined, category: editForm.category, content})
    editVisible.value = false
    ElMessage({message: t('aiMemorySaved'), type: 'success', plain: true, grouping: true})
    await loadMemory()
  } catch (e) {
    //错误提示已由 axios 拦截器统一处理
  } finally {
    editLoading.value = false
  }
}

function removeMemory(item) {
  ElMessageBox.confirm(t('aiMemoryDeleteConfirm'), t('aiMemoryDelete'), {
    confirmButtonText: t('confirm'),
    cancelButtonText: t('cancel'),
    type: 'warning',
  }).then(async () => {
    try {
      await aiMemoryRemove([item.id])
      ElMessage({message: t('aiMemoryDeleted'), type: 'success', plain: true, grouping: true})
      await loadMemory()
    } catch (e) {
      //错误提示已由 axios 拦截器统一处理
    }
  }).catch(() => {
  })
}

function clearMemory() {
  ElMessageBox.confirm(t('aiMemoryClearConfirm'), t('aiMemoryClear'), {
    confirmButtonText: t('confirm'),
    cancelButtonText: t('cancel'),
    type: 'warning',
  }).then(async () => {
    try {
      await aiMemoryClear()
      memoryProfile.value = ''
      memoryList.value = []
      ElMessage({message: t('aiMemoryCleared'), type: 'success', plain: true, grouping: true})
    } catch (e) {
      //错误提示已由 axios 拦截器统一处理
    }
  }).catch(() => {
  })
}

function editProfile() {
  ElMessageBox.prompt(t('aiMemoryProfilePrompt'), t('aiMemoryProfileTitle'), {
    confirmButtonText: t('confirm'),
    cancelButtonText: t('cancel'),
    inputType: 'textarea',
    inputValue: memoryProfile.value,
  }).then(async ({value}) => {
    try {
      await aiMemorySaveProfile(value || '')
      memoryProfile.value = value || ''
      ElMessage({message: t('aiMemoryProfileSaved'), type: 'success', plain: true, grouping: true})
    } catch (e) {
      //错误提示已由 axios 拦截器统一处理
    }
  }).catch(() => {
  })
}
</script>

<style scoped lang="scss">
.ai-page {
  display: flex;
  //默认全屏对话; 启用形象后由 .ai-live2d 占据左侧, 右侧对话区自适应
  flex-direction: row;
  height: 100%;
  min-height: 0;
  width: 100%;
  max-width: 100%;
  //兜底: 任何子元素都不该把整页撑出横向滚动条(手机端会被裁断)
  overflow: hidden;
  background: var(--extra-light-fill, transparent);
}

//右侧对话区: 原页面内容整体包在这里, 保持原有的纵向布局
.ai-right {
  flex: 1;
  min-width: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
}

.ai-live2d {
  flex-shrink: 0;
  position: relative;
  width: clamp(280px, 32%, 420px);
  height: 100%;
  overflow: hidden;
  border-right: 1px solid var(--el-border-color-lighter);
  background:
    radial-gradient(120% 60% at 50% 100%, var(--el-color-primary-light-9) 0%, transparent 70%),
    linear-gradient(180deg, var(--el-fill-color-blank) 0%, var(--el-fill-color-light) 100%);

  .live2d-glow {
    position: absolute;
    left: 50%;
    bottom: 18%;
    width: 68%;
    padding-bottom: 68%;
    transform: translateX(-50%);
    border-radius: 50%;
    background: radial-gradient(circle, var(--el-color-primary-light-9) 0%, transparent 68%);
    filter: blur(6px);
    pointer-events: none;
  }

  .live2d-foot {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 10px 14px;
    background: linear-gradient(180deg, transparent 0%, var(--el-fill-color-light) 62%);
  }

  .live2d-name {
    flex: 1;
    min-width: 0;
    font-size: 12px;
    color: var(--el-text-color-secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .live2d-btn {
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border-radius: 8px;
    border: 1px solid transparent;
    background: transparent;
    color: var(--el-text-color-secondary);
    cursor: pointer;
    transition: color .16s ease, border-color .16s ease;

    &:hover {
      color: var(--el-color-primary);
      border-color: var(--el-border-color-lighter);
    }
  }

  .live2d-err {
    position: absolute;
    left: 10px;
    right: 10px;
    top: 10px;
    padding: 8px 10px;
    border-radius: 8px;
    font-size: 12px;
    line-height: 1.5;
    color: var(--el-color-danger);
    background: var(--el-color-danger-light-9);
    overflow-wrap: anywhere;
  }
}

.ai-head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px 20px;
  border-bottom: 1px solid var(--el-border-color-lighter);

  .head-badge {
    flex-shrink: 0;
    width: 38px;
    height: 38px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 12px;
    color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
  }

  .head-text {
    flex: 1;
    min-width: 0;
  }

  .head-title {
    font-size: 15px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  .head-sub {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    margin-top: 2px;
  }

  .head-clear {
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: var(--el-text-color-secondary);
    font-size: 13px;
  }

  .head-memory {
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: var(--el-text-color-secondary);
    font-size: 13px;
  }

  .head-live2d {
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: var(--el-text-color-secondary);
    font-size: 13px;
  }
}

//AI 记忆面板
.memory-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-height: 120px;

  .memory-desc {
    font-size: 12px;
    line-height: 1.6;
    color: var(--el-text-color-secondary);
  }

  .memory-block {
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 10px;
    padding: 12px 14px;
    background: var(--el-fill-color-blank);
  }

  .block-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 8px;
  }

  .block-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  .block-count {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .profile-text {
    font-size: 13px;
    line-height: 1.7;
    color: var(--el-text-color-regular);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .profile-empty,
  .memory-empty {
    font-size: 12px;
    color: var(--el-text-color-placeholder);
    padding: 6px 0;
  }

  .memory-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .memory-item {
    border: 1px solid var(--el-border-color-extra-light);
    border-radius: 8px;
    padding: 8px 10px;
    background: var(--el-fill-color-light);
  }

  .item-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .item-cat {
    font-size: 11px;
    color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
    border-radius: 4px;
    padding: 1px 6px;
  }

  .item-time {
    font-size: 11px;
    color: var(--el-text-color-placeholder);
  }

  .item-content {
    font-size: 13px;
    line-height: 1.6;
    color: var(--el-text-color-regular);
    margin: 6px 0;
    overflow-wrap: anywhere;
  }

  .item-actions {
    display: flex;
    gap: 12px;
  }

  .item-btn {
    border: none;
    background: none;
    padding: 0;
    font-size: 12px;
    color: var(--el-color-primary);
    cursor: pointer;

    &.is-danger {
      color: var(--el-color-danger);
    }
  }

  .memory-footer {
    display: flex;
    gap: 8px;
    margin-top: 12px;
  }
}

.edit-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;

  .edit-label {
    font-size: 13px;
    color: var(--el-text-color-regular);
  }

  .edit-select {
    width: 170px;
  }
}

.ai-body {
  flex: 1;
  min-height: 0;
  width: 100%;

  //消息区只允许纵向滚动, 横向一律由内容换行解决
  :deep(.el-scrollbar__wrap) {
    overflow-x: hidden;
  }
}

.ai-inner {
  width: 100%;
  max-width: 760px;
  margin: 0 auto;
  padding: 22px 20px 26px;
  box-sizing: border-box;
  //overflow-wrap 会继承: 长串(URL/邮箱/密码/连续英文)强制断行, 修复手机端被撑破后裁断
  overflow-wrap: anywhere;
  word-break: break-word;
}

.ai-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 26px 0 10px;
  text-align: center;

  .empty-badge {
    width: 66px;
    height: 66px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 20px;
    color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
  }

  .empty-title {
    margin-top: 16px;
    font-size: 18px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  .empty-desc {
    margin-top: 8px;
    max-width: 460px;
    font-size: 13px;
    line-height: 1.7;
    color: var(--el-text-color-secondary);
  }

  .preset-label {
    margin: 30px 0 12px;
    font-size: 12px;
    letter-spacing: .04em;
    text-transform: uppercase;
    color: var(--el-text-color-placeholder);
  }

  .preset-grid {
    width: 100%;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
    @media (max-width: 600px) {
      grid-template-columns: 1fr;
    }
  }

  .preset-card {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 14px 16px;
    border-radius: 12px;
    border: 1px solid var(--el-border-color);
    background: var(--el-bg-color);
    color: var(--el-text-color-regular);
    cursor: pointer;
    text-align: left;
    font-size: 13px;
    transition: border-color .18s ease, transform .18s ease, box-shadow .18s ease;

    &:hover {
      border-color: var(--el-color-primary);
      transform: translateY(-1px);
      box-shadow: 0 8px 20px -14px rgba(0, 0, 0, .5);
    }

    .preset-name {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }

    .preset-arrow {
      color: var(--el-text-color-placeholder);
    }

    //删除类预设用危险色区分, 避免和普通整理操作混淆
    &.is-danger {
      color: var(--el-color-danger);

      &:hover {
        border-color: var(--el-color-danger);
      }
    }
  }
}

.msg-row {
  display: flex;
  gap: 10px;
  margin-bottom: 20px;
  //flex 子项默认 min-width:auto, 会被长内容顶宽, 这里显式压成 0
  min-width: 0;

  &.user {
    justify-content: flex-end;
  }

  &.assistant {
    align-items: flex-start;
  }
}

.user-bubble {
  max-width: 78%;
  padding: 10px 14px;
  border-radius: 14px 14px 4px 14px;
  background: var(--el-color-primary);
  color: #fff;
  font-size: 14px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-word;
}

/* AI 形象图: 头像容器保持原尺寸, 图片撑满并沿用容器的圆角 */
.badge-img {
  width: 100%;
  height: 100%;
  display: block;
  border-radius: inherit;
  object-fit: cover;
}

/* 用户气泡里的附件 */
.bubble-attach {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 6px;
}

.bubble-thumb {
  display: block;
  max-width: 160px;
  max-height: 160px;
  border-radius: 8px;
}

.bubble-file {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  padding: 3px 8px;
  border-radius: 8px;
  font-size: 12px;
  background: rgba(255, 255, 255, .22);
}

.bubble-file-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 输入框上方的待发送附件 */
.attach-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 0 20px 10px;
}

.attach-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 220px;
  padding: 5px 6px 5px 8px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--el-fill-color-light);
  font-size: 12px;
  color: var(--el-text-color-regular);
}

.attach-thumb {
  display: block;
  width: 26px;
  height: 26px;
  border-radius: 6px;
  object-fit: cover;
}

.attach-name {
  max-width: 140px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.attach-del {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  padding: 0;
  border: none;
  border-radius: 50%;
  cursor: pointer;
  color: var(--el-text-color-secondary);
  background: transparent;

  &:hover {
    color: var(--el-color-danger);
    background: var(--el-color-danger-light-9);
  }
}

.bot-avatar {
  flex-shrink: 0;
  width: 30px;
  height: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

.bot-content {
  flex: 1;
  min-width: 0;
}

.bot-reply {
  font-size: 14px;
  line-height: 1.75;
  color: var(--el-text-color-primary);
  white-space: pre-wrap;
  word-break: break-word;

  &.is-error {
    color: var(--el-color-danger);
  }
}

.search-fail {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 10px;
  padding: 8px 11px;
  border-radius: 8px;
  font-size: 12.5px;
  color: var(--el-color-warning);
  background: var(--el-color-warning-light-9);
}

.source-card {
  margin-top: 10px;
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
  background: var(--el-bg-color);
  padding: 10px 14px;

  .source-head {
    display: flex;
    align-items: center;
    gap: 7px;
    margin-bottom: 6px;
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  .source-item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 3px 0;
    font-size: 12.5px;
    line-height: 1.5;
    color: var(--el-text-color-regular);
    text-decoration: none;

    &:hover .source-title {
      color: var(--el-color-primary);
      text-decoration: underline;
    }
  }

  .source-index {
    flex-shrink: 0;
    width: 18px;
    height: 18px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 6px;
    font-size: 11px;
    color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
  }

  .source-title {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .source-link {
    flex-shrink: 0;
    color: var(--el-text-color-placeholder);
  }
}

.bot-typing {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 6px 0;

  .dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--el-color-primary);
    animation: ai-blink 1.2s infinite ease-in-out;
  }

  .dot:nth-child(2) {
    animation-delay: .18s;
  }

  .dot:nth-child(3) {
    animation-delay: .36s;
  }

  .typing-text {
    margin-left: 6px;
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }
}

.typing-hint {
  margin-top: 8px;
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--el-text-color-placeholder);
}

@keyframes ai-blink {
  0%, 80%, 100% {
    opacity: .25;
    transform: translateY(0);
  }
  40% {
    opacity: 1;
    transform: translateY(-2px);
  }
}

.voice-card {
  margin-top: 12px;
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
  background: var(--el-bg-color);
  padding: 10px 12px;
  cursor: pointer;
  transition: background .15s;
}

.voice-card:hover {
  background: var(--el-fill-color-light);
}

.voice-card.is-playing {
  border-color: var(--el-color-primary);
}

.voice-card audio {
  display: none;
}

.voice-head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--el-text-color-primary);
}

.voice-play {
  width: 26px;
  height: 26px;
  flex: 0 0 auto;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--el-color-primary);
  color: #fff;
}

.voice-title {
  flex: 1;
  font-weight: 600;
}

.voice-time {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
}

.voice-dl {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--el-color-primary);
  text-decoration: none;
  padding: 2px;
}

.voice-fail {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.plan-card {
  margin-top: 12px;
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
  background: var(--el-bg-color);
  overflow: hidden;

  .plan-head {
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 11px 14px;
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-primary);
    background: var(--el-fill-color-light);
    border-bottom: 1px solid var(--el-border-color-lighter);
  }
}

.plan-actions {
  padding: 6px 14px;
}

.plan-action {
  padding: 10px 0;
  border-bottom: 1px dashed var(--el-border-color-lighter);

  &:last-child {
    border-bottom: 0;
  }

  .action-top {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .action-icon {
    width: 26px;
    height: 26px;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 8px;
    background: var(--el-fill-color);
    color: var(--el-text-color-regular);

    &.delete, &.deleteEmails, &.deleteUsers {
      background: var(--el-color-danger-light-9);
      color: var(--el-color-danger);
    }

    &.categorize, &.autoCategorize {
      background: var(--el-color-primary-light-9);
      color: var(--el-color-primary);
    }

    &.star {
      background: var(--el-color-warning-light-9);
      color: var(--el-color-warning);
    }
  }

  .action-name {
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  .action-tag {
    font-size: 11px;
    padding: 1px 7px;
    border-radius: 6px;
    color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
  }

  .action-count {
    margin-left: auto;
    font-size: 12px;
    color: var(--el-text-color-secondary);

    &.is-empty {
      color: var(--el-text-color-placeholder);
    }
  }

  .action-desc {
    margin-top: 6px;
    padding-left: 34px;
    font-size: 12.5px;
    line-height: 1.6;
    color: var(--el-text-color-secondary);
  }

  .action-hint {
    margin-top: 4px;
    padding-left: 34px;
    font-size: 12px;
    color: var(--el-color-warning);
  }

  .action-samples {
    margin-top: 8px;
    padding-left: 34px;

    .samples-label {
      display: block;
      margin-bottom: 4px;
      font-size: 11px;
      letter-spacing: .04em;
      text-transform: uppercase;
      color: var(--el-text-color-placeholder);
    }

    .sample-item {
      display: flex;
      align-items: baseline;
      gap: 8px;
      padding: 2px 0;
      font-size: 12px;
      line-height: 1.5;
    }

    .sample-subject {
      flex: 1;
      min-width: 0;
      color: var(--el-text-color-regular);
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }

    .sample-from {
      flex-shrink: 0;
      max-width: 45%;
      color: var(--el-text-color-placeholder);
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
  }

  /*发信卡片: 逐行列出收件信息, 正文单独给出预览区*/
  .action-mail {
    margin-top: 8px;
    padding-left: 34px;

    .mail-line {
      display: flex;
      align-items: baseline;
      gap: 8px;
      padding: 1px 0;
      font-size: 12px;
      line-height: 1.5;
    }

    .mail-label {
      flex-shrink: 0;
      width: 44px;
      color: var(--el-text-color-placeholder);
    }

    .mail-value {
      flex: 1;
      min-width: 0;
      color: var(--el-text-color-regular);
      overflow-wrap: anywhere;
    }

    .mail-preview {
      margin-top: 6px;
      padding: 8px 10px;
      max-height: 140px;
      overflow-y: auto;
      border-radius: 8px;
      font-size: 12px;
      line-height: 1.6;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      color: var(--el-text-color-regular);
      background: var(--el-fill-color-light);
    }
  }
}

.plan-warn {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 14px;
  padding: 8px 11px;
  border-radius: 8px;
  font-size: 12.5px;
  color: var(--el-color-danger);
  background: var(--el-color-danger-light-9);
}

.plan-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding: 12px 14px;

  .btn-ghost {
    color: var(--el-text-color-regular);
  }

  .btn-run {
    min-width: 112px;
  }

  .running-text {
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }
}

.result-card {
  margin-top: 12px;
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
  background: var(--el-bg-color);
  padding: 11px 14px;

  .result-head {
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-primary);
    margin-bottom: 6px;
  }

  .result-item {
    padding: 3px 0;
    font-size: 12.5px;
    color: var(--el-text-color-regular);

    .result-row {
      display: flex;
      align-items: center;
      gap: 7px;
    }

    .ok {
      color: var(--el-color-success);
    }

    .fail {
      color: var(--el-color-danger);
    }

    .created-list {
      margin: 4px 0 2px 22px;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .created-item {
      display: flex;
      align-items: center;
      gap: 8px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      color: var(--el-text-color-primary);
      word-break: break-all;
    }

    .created-pwd {
      color: var(--el-color-warning);
    }
  }
}

.ai-input {
  display: flex;
  align-items: flex-end;
  gap: 10px;
  padding: 14px 20px 16px;
  border-top: 1px solid var(--el-border-color-lighter);
  background: var(--el-bg-color);

  //输入框占据剩余宽度, 两侧的开关与发送按钮固定在两端
  :deep(.el-textarea) {
    flex: 1;
    min-width: 0;
  }

  :deep(.el-textarea__inner) {
    border-radius: 10px;
    padding: 9px 12px;
    box-shadow: none;
  }

  //联网搜索: 开关 + 来源设置合成一组, 窄屏也不容易挤爆输入栏
  .search-tools {
    flex-shrink: 0;
    display: inline-flex;
    align-items: stretch;
    height: 38px;
    border: 1px solid var(--el-border-color);
    border-radius: 10px;
    background: var(--el-bg-color);
    overflow: hidden;
    transition: border-color .18s ease, background .18s ease;

    &:hover {
      border-color: var(--el-color-primary);
    }

    //开启联网搜索时整组高亮, 让用户明确知道本次会联网
    &.is-on {
      border-color: var(--el-color-primary);
      background: var(--el-color-primary-light-9);
    }

    .search-toggle,
    .search-caret {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      border: none;
      background: transparent;
      color: var(--el-text-color-secondary);
      font-size: 13px;
      cursor: pointer;
      white-space: nowrap;
      padding: 0 11px;
      transition: color .18s ease;

      &:hover {
        color: var(--el-color-primary);
      }
    }

    .search-caret {
      border-left: 1px solid var(--el-border-color-lighter);
      padding: 0 8px;
    }

    &.is-on .search-toggle,
    &.is-on .search-caret {
      color: var(--el-color-primary);
    }
  }

  //思考等级: 只有模型支持时才出现, 与联网按钮同高同风格
  .thinking-tools {
    flex-shrink: 0;
    display: inline-flex;

    .thinking-btn {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      height: 38px;
      padding: 0 10px;
      border: 1px solid var(--el-border-color);
      border-radius: 10px;
      background: var(--el-bg-color);
      color: var(--el-text-color-secondary);
      font-size: 13px;
      cursor: pointer;
      white-space: nowrap;
      transition: color .18s ease, border-color .18s ease;

      &:hover {
        color: var(--el-color-primary);
        border-color: var(--el-color-primary);
      }
    }
  }

  //附件按钮与隐藏的文件选择框
  .attach-btn {
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 38px;
    padding: 0;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 10px;
    cursor: pointer;
    color: var(--el-text-color-regular);
    background: var(--el-fill-color-light);

    &:hover:not(:disabled) {
      color: var(--el-color-primary);
      border-color: var(--el-color-primary);
    }

    &:disabled {
      cursor: not-allowed;
      opacity: .55;
    }
  }

  .file-input {
    display: none;
  }

  .send-btn {
    flex-shrink: 0;
    height: 38px;
    width: 46px;
    padding: 0;
  }
}

@media (max-width: 900px) {
  //窄屏放不下左右分栏, 形象区让位, 对话恢复全屏
  .ai-live2d {
    display: none;
  }
}

@media (max-width: 600px) {
  .ai-head {
    padding: 13px 14px;
  }

  .ai-inner {
    padding: 18px 14px 22px;
  }

  //窄屏左右内边距与输入栏对齐
  .attach-list {
    padding: 0 14px 8px;
  }

  .ai-input {
    padding: 12px 14px 14px;
    gap: 8px;

    //窄屏只留图标, 给输入框让出空间
    .search-tools {
      .search-toggle {
        padding: 0 9px;

        span {
          display: none;
        }
      }

      .search-caret {
        padding: 0 7px;
      }
    }
  }
}
</style>

<!-- 弹层会被 teleport 到 body 外, 所以这层样式不能加 scoped -->
<style lang="scss">
.thinking-popover {
  .thinking-set {
    display: flex;
    flex-direction: column;
    gap: 4px;

    .set-title {
      font-size: 14px;
      font-weight: 600;
      color: var(--el-text-color-primary);
      margin-bottom: 2px;
    }

    .thinking-opt {
      display: flex;
      align-items: center;
      width: 100%;
      padding: 7px 10px;
      border: 1px solid transparent;
      border-radius: 8px;
      background: transparent;
      color: var(--el-text-color-regular);
      font-size: 13px;
      text-align: left;
      cursor: pointer;
      transition: background .16s ease, color .16s ease;

      &:hover {
        background: var(--el-fill-color-light);
      }

      &.active {
        color: var(--el-color-primary);
        border-color: var(--el-color-primary);
        background: var(--el-color-primary-light-9);
      }
    }

    .set-tip {
      margin-top: 4px;
      font-size: 12px;
      line-height: 1.5;
      color: var(--el-text-color-secondary);
    }
  }
}

.search-set-popover {
  .search-set {
    display: flex;
    flex-direction: column;
    gap: 6px;

    .set-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 4px;
    }

    .set-title {
      font-size: 14px;
      font-weight: 600;
      color: var(--el-text-color-primary);
    }

    .set-label {
      font-size: 12px;
      color: var(--el-text-color-secondary);
    }

    .set-select {
      width: 100%;
    }

    .set-tip {
      font-size: 11.5px;
      line-height: 1.55;
      color: var(--el-text-color-placeholder);
    }
  }
}

.live2d-dialog {
  .live2d-panel {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .live2d-row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 14px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 10px;
    background: var(--el-fill-color-blank);
  }

  .row-text {
    flex: 1;
    min-width: 0;
  }

  .row-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  .row-desc {
    margin-top: 2px;
    font-size: 12px;
    line-height: 1.5;
    color: var(--el-text-color-secondary);
  }

  .panel-label {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .model-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    max-height: 200px;
    overflow-y: auto;
  }

  .model-item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 10px;
    border: 1px solid var(--el-border-color-extra-light);
    border-radius: 8px;
    background: var(--el-fill-color-light);
    cursor: pointer;

    &.active {
      border-color: var(--el-color-primary);
      background: var(--el-color-primary-light-9);

      .model-dot {
        border-color: var(--el-color-primary);
        background: var(--el-color-primary);
        box-shadow: inset 0 0 0 2px var(--el-color-primary-light-9);
      }
    }
  }

  .model-dot {
    flex-shrink: 0;
    width: 12px;
    height: 12px;
    border: 1.5px solid var(--el-border-color);
    border-radius: 50%;
    box-sizing: border-box;
  }

  .model-name {
    flex: 1;
    min-width: 0;
    font-size: 13px;
    color: var(--el-text-color-regular);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .model-tag {
    flex-shrink: 0;
    padding: 1px 5px;
    border-radius: 4px;
    font-size: 10px;
    line-height: 1.5;
    color: var(--el-text-color-secondary);
    background: var(--el-fill-color-darker);
  }

  .upload-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .upload-tip {
    font-size: 11.5px;
    line-height: 1.6;
    color: var(--el-text-color-placeholder);
  }

  .hidden-input {
    display: none;
  }

  .model-del {
    flex-shrink: 0;
    display: inline-flex;
    padding: 2px;
    border: none;
    background: none;
    color: var(--el-text-color-secondary);
    cursor: pointer;

    &:hover {
      color: var(--el-color-danger);
    }
  }

  .model-empty {
    padding: 10px 0;
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }

  .add-box {
    display: flex;
    flex-direction: column;
    gap: 8px;

    .el-button {
      align-self: flex-start;
    }
  }

  .panel-tip {
    font-size: 11.5px;
    line-height: 1.6;
    color: var(--el-text-color-placeholder);
  }
}
</style>