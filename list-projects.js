/**
 * 查询当前 AK/SK 可访问的项目列表（含 project_id 与区域）
 * 用法：npm run list-projects
 */
require('dotenv').config();

const { GlobalCredentials } = require('@huaweicloud/huaweicloud-sdk-core/auth/GlobalCredentials');
const { IamClient } = require('@huaweicloud/huaweicloud-sdk-iam/v3/IamClient');
const { IamRegion } = require('@huaweicloud/huaweicloud-sdk-iam/v3/IamRegion');
const { KeystoneListAuthProjectsRequest } = require('@huaweicloud/huaweicloud-sdk-iam/v3/model/KeystoneListAuthProjectsRequest');

async function main() {
  const ak = process.env.HUAWEICLOUD_SDK_AK;
  const sk = process.env.HUAWEICLOUD_SDK_SK;

  if (!ak || !sk) {
    console.error('请在 .env 中配置 HUAWEICLOUD_SDK_AK 和 HUAWEICLOUD_SDK_SK');
    process.exit(1);
  }

  const credentials = new GlobalCredentials().withAk(ak).withSk(sk);

  const client = IamClient.newBuilder()
    .withCredential(credentials)
    .withRegion(IamRegion.valueOf('cn-north-4'))
    .build();

  const request = new KeystoneListAuthProjectsRequest();
  const result = await client.keystoneListAuthProjects(request);
  const projects = result.projects || [];

  console.log(`共 ${projects.length} 个项目：\n`);
  for (const p of projects) {
    console.log(`名称: ${p.name}`);
    console.log(`ID:   ${p.id}`);
    console.log(`启用: ${p.enabled}`);
    console.log('---');
  }

  console.log('\n请将对应区域的项目 ID 填入 .env 的 HUAWEICLOUD_PROJECT_ID');
  console.log('同时将 HUAWEICLOUD_REGION 设为该项目对应区域（如 cn-north-4）');
}

main().catch((err) => {
  console.error('查询项目失败:', err.message || err);
  if (err.errorMsg) console.error(err.errorMsg);
  if (err.errorCode) console.error('错误码:', err.errorCode);
  process.exit(1);
});
