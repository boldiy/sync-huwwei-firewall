/**
 * 同步当前公网 IP 到华为云安全组规则（单次）
 */
require('dotenv').config();

const { fetchPublicIp } = require('./lib/public-ip');
const { upsertEnvValue } = require('./lib/env-file');
const { updateByRuleId } = require('./update-remote-ip');

function resolveRuleId(cliRuleId) {
  return cliRuleId || process.env.HUAWEICLOUD_SYNC_RULE_ID;
}

/**
 * @param {object} options
 * @param {string} [options.ruleId] 规则 ID
 * @param {string} [options.publicIp] 已获取的公网 IP（可选，不传则自动获取）
 * @param {boolean} [options.quiet] 减少日志
 * @returns {Promise<{ skipped: boolean, oldRuleId: string, newRuleId: string, oldCidr: string, newCidr: string, publicIp: string }>}
 */
async function syncOnce(options = {}) {
  const ruleId = resolveRuleId(options.ruleId);
  if (!ruleId) {
    throw new Error(
      '请指定规则 ID，或在 .env 中配置 HUAWEICLOUD_SYNC_RULE_ID\n示例: node sync-my-ip.js <规则ID>'
    );
  }

  const publicIp = options.publicIp || (await fetchPublicIp());
  if (!options.quiet) {
    console.log(`当前公网 IP: ${publicIp}`);
  }

  const result = await updateByRuleId(ruleId, publicIp);

  // 进程内同步最新 ruleId，便于守护进程继续使用
  process.env.HUAWEICLOUD_SYNC_RULE_ID = result.newRuleId;

  if (result.newRuleId !== ruleId || !options.skipEnvWrite) {
    upsertEnvValue('HUAWEICLOUD_SYNC_RULE_ID', result.newRuleId);
    if (!options.quiet && result.newRuleId !== ruleId) {
      console.log(`已更新 .env 中的 HUAWEICLOUD_SYNC_RULE_ID=${result.newRuleId}`);
    }
  }

  return { ...result, publicIp };
}

async function main() {
  const ruleId = process.argv[2];
  console.log('正在获取当前公网 IP...');
  const result = await syncOnce({ ruleId });

  if (result.skipped) {
    console.log('同步结束：IP 未变化');
  } else {
    console.log(`同步结束：${result.oldCidr} -> ${result.newCidr}`);
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('同步失败:', err.message || err);
    if (err.errorMsg) console.error(err.errorMsg);
    if (err.errorCode) console.error('错误码:', err.errorCode);
    process.exit(1);
  });
}

module.exports = {
  syncOnce,
  resolveRuleId,
};
