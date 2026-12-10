# 饭团小灶 · Cloudflare 家庭点餐系统

这是一个可直接上传到 GitHub、再通过 Cloudflare Workers Builds 部署的家庭多人点餐系统。

## 目录

- `Cloudflare/`：Worker、D1、R2 和静态资源部署配置
- `Web/`：正式网站和内置菜品图片
- `Demo/`：离线原型预览
- `Requirement/`：需求文档和验收记录

## 用 GitHub 网页端发布

1. 在 GitHub 新建一个仓库。
2. 把本项目根目录下的全部文件上传到仓库根目录。
3. 在 Cloudflare 创建 Workers 项目并连接这个 GitHub 仓库。
4. Root directory 填写 `Cloudflare`。
5. Build command 填写 `npm install`。
6. Deploy command 填写 `npx wrangler deploy`。
7. 在 Cloudflare D1 创建名为 `fantuan-xiaozhao` 的数据库，把返回的 `database_id` 写入 `Cloudflare/wrangler.toml`。
8. 在 Cloudflare R2 创建名为 `fantuan-xiaozhao-images` 的存储桶。
9. 在 Cloudflare D1 控制台执行 `Cloudflare/schema.sql`。
10. 提交 `wrangler.toml` 修改，等待 Cloudflare 自动部署。

更详细的操作步骤见 `Cloudflare/README.md`。

## 重要说明

- 不要把 `Web/data/state.json` 上传到 GitHub；本发布包已经排除了本地运行时订单数据。
- 正式使用时，菜单、订单和上传图片分别保存到 Cloudflare D1 和 R2。
- 这个项目不包含任何 Cloudflare 密钥或个人账号信息。
