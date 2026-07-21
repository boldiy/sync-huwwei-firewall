/**
 * 定时检查公网 IP，有变化时自动同步到华为云安全组
 *
 * 用法：
 *   node watch-my-ip.js
 *   npm run watch-my-ip
 *
 * 配置（.env）：
 *   HUAWEICLOUD_SYNC_RULE_ID=规则ID
 *   HUAWEICLOUD_SYNC_INTERVAL_MINUTES=5   # 检查间隔，默认 5 分钟
 */
require('dotenv').config();

const { fetchPublicIp } = require('./lib/public-ip');
const { syncOnce, resolveRuleId } = require('./sync-my-ip');

function now() {
  return new Date().toLocaleString('zh-CN', { hour12: false });
}

function getIntervalMs() {
  const minutes = Number(process.env.HUAWEICLOUD_SYNC_INTERVAL_MINUTES || 5);
  if (!Number.isFinite(minutes) || minutes <= 0) {
    return 5 * 60 * 1000;
  }
  return minutes * 60 * 1000;
}

async function main() {
  const ruleId = resolveRuleId(process.argv[2]);
  if (!ruleId) {
    console.error('请在 .env 中配置 HUAWEICLOUD_SYNC_RULE_ID，或传入规则 ID');
    console.error('示例: node watch-my-ip.js <规则ID>');
    process.exit(1);
  }

  const intervalMs = getIntervalMs();
  const intervalMin = intervalMs / 60000;

  console.log(`[${now()}] 启动 IP 监控`);
  console.log(`规则 ID: ${ruleId}`);
  console.log(`检查间隔: ${intervalMin} 分钟`);
  console.log('按 Ctrl+C 停止\n');

  let lastPublicIp = null;
  let busy = false;

  async function tick(isFirst) {
    if (busy) {
      console.log(`[${now()}] 上次同步尚未结束，跳过本轮`);
      return;
    }
    busy = true;
    try {
      console.log(`[${now()}] 检查公网 IP...`);
      const publicIp = await fetchPublicIp();

      if (!isFirst && lastPublicIp && publicIp === lastPublicIp) {
        console.log(`[${now()}] IP 未变化: ${publicIp}`);
        return;
      }

      if (lastPublicIp && publicIp !== lastPublicIp) {
        console.log(`[${now()}] IP 变化: ${lastPublicIp} -> ${publicIp}，开始同步...`);
      } else {
        console.log(`[${now()}] 首次同步 / 校验: ${publicIp}`);
      }

      const result = await syncOnce({ publicIp });
      lastPublicIp = publicIp;

      if (result.skipped) {
        console.log(`[${now()}] 云端已是最新: ${result.newCidr}`);
      } else {
        console.log(`[${now()}] 已同步到华为云: ${result.oldCidr} -> ${result.newCidr}`);
        console.log(`[${now()}] 当前规则 ID: ${result.newRuleId}`);
      }
    } catch (err) {
      console.error(`[${now()}] 检查/同步失败:`, err.message || err);
      if (err.errorMsg) console.error(err.errorMsg);
      if (err.errorCode) console.error('错误码:', err.errorCode);
      // 不退出进程，继续下一轮重试
    } finally {
      busy = false;
      console.log(`[${now()}] 下次检查约 ${intervalMin} 分钟后\n`);
    }
  }

  await tick(true);
  setInterval(() => {
    tick(false);
  }, intervalMs);
}

main().catch((err) => {
  console.error('启动失败:', err.message || err);
  process.exit(1);
});
