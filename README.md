# 掼蛋

本地四人掼蛋。规则按国家体育总局《竞技掼蛋竞赛规则（试行）》（2022）。

## 开始一局

在仓库根目录运行：

```bash
python3 -m http.server 8080
```

浏览器打开 <http://127.0.0.1:8080>。

选人机对战或四人轮流。人机对战可选简单、普通、困难。默认是普通。选座位后点开始。

出牌、不要、进贡和还贡都在牌桌上完成。本局结束后点导出本局，可以复制到剪贴板，或下载同一份纯文本。文本开头是给分析用的固定说明，后面是完整对局记录。

## 跑测试

```bash
npm test
```

生成样例记录：

```bash
npm run sample
```

样例文件是 [docs/sample-deal.txt](docs/sample-deal.txt)。程序对规则的具体判法写在 [docs/rules.md](docs/rules.md)。

合并到 `main` 后，GitHub Actions 会把这个静态页面发布到 GitHub Pages。
