const fs = require('fs');
const path = require('path');

const ENV_PATH = path.join(__dirname, '..', '.env');

/**
 * 更新 .env 中某个键；不存在则追加
 */
function upsertEnvValue(key, value, envPath = ENV_PATH) {
  let content = '';
  if (fs.existsSync(envPath)) {
    content = fs.readFileSync(envPath, 'utf8');
  }

  const line = `${key}=${value}`;
  const re = new RegExp(`^${key}=.*$`, 'm');
  if (re.test(content)) {
    content = content.replace(re, line);
  } else {
    content = content.replace(/\s*$/, '') + `\n\n# 自动同步公网 IP 的安全组规则 ID（替换后会更新）\n${line}\n`;
  }

  fs.writeFileSync(envPath, content, 'utf8');
}

module.exports = {
  ENV_PATH,
  upsertEnvValue,
};
