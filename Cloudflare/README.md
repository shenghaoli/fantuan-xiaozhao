# 饭团小灶 · Cloudflare 部署目录

这个目录把现有网页部署到 Cloudflare Workers，并使用 D1 保存菜单和订单、R2 保存上传图片。

执行命令请参见 `../Web/README.md`。首次部署前必须把 `wrangler.toml` 里的 `database_id` 替换成真实 D1 数据库 ID。
