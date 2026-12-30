# 圣经画卷

漫画来自 @GenRyoma 的公开作品，按故事顺序归档。

## 在线访问

- **官方网站 / 漫画画廊：** [https://yanlvlab.github.io/bible-scroll/](https://yanlvlab.github.io/bible-scroll/)
- **圣言阅读室：** [https://yanlvlab.github.io/bible-scroll/reader/](https://yanlvlab.github.io/bible-scroll/reader/)
- **桌面手机尺寸交互预览：** [https://yanlvlab.github.io/bible-scroll/reader/mobile-preview.html](https://yanlvlab.github.io/bible-scroll/reader/mobile-preview.html)

## 漫画画廊

首页从 `episodes.json` 与 `reader/comic-anchors.json` 动态显示最新展映、故事分组、参考经文、检索和阅读进度；没有脚本时仍可使用现有静态链接。每话支持逐页展览、缩略图导览、长卷模式、键盘左右键、移动端滑动及放大阅读；进度仅存于本机。新漫画收录后，应按实际漫画内容添加经节锚点。静态缩略图为 `pages/epXX/thumbs.webp`，各原画文件不做修改。

## 圣言阅读室

访问 `reader/`。阅读器支持旧约/新约书卷与章节、完整原 PDF 书签目录、原页链接、经文全文检索、章/页导航、注释、书签、字号、行距、深色主题、逐节漫画伴读、右键读经笔记、选中文字六色高亮及复制。个人导入的数据、书签以及访客的个人读经笔记存于当前浏览器，不传到服务器。馆主将本机 JSON 笔记备份交给维护者后，可更新公开仓库，访客可阅读但无法修改。笔记支持编辑、删除、JSON 导出及合并导入。漫画页脚对应关系在 `reader/comic-anchors.json` 维护，匹配经节结束后插入漫画，点击图片可打开逐页大图阅读；阅读工具栏可切换纯经文。

### 导入个人资料

从有权使用的 PDF 生成个人阅读资料：

```sh
pip install pymupdf
python scripts/extract_bible.py input.pdf my-bible.reader.json.gz
```

打开阅读室默认加载结构化经文资料，也可以导入自己的数据包（浏览器清理站点数据后需重新导入）。提取过程保存 PDF 的原始文字跨度、页码、书签层级、链接区域及目的页和坐标；阅读模式重排文字，原页模式按源文字区域展示链接，不是 PDF 的完整视觉复刻。

**版权与来源**：本站为非商业个人项目。思高圣经译文及注释等权利归相应权利人；仅提供结构化阅读资料，未上传原 PDF。详见 [来源与版权、侵权反馈](reader/rights.html)。侵删声明不构成权利许可。


### 馆主公开札记

- 公开笔记存于 `reader/public-notes.json`，通过 GitHub Pages 向访客展示。经文旁的数字标记与右侧带署名的笔记卡一一对应，同时可在「笔记」中的「馆主公开札记」列表检索。
- 所有个人笔记默认只存本机；左下角可导出/导入 `圣经画卷-读经笔记.json`，馆主明确要求公开时由维护者按 ID 合并新增和更新，不自动覆盖或删除公开笔记。访客笔记不会上传。
- 公开笔记对任何人可见，Git 历史、搜索缓存或副本可能在删除后仍保留原内容。请勿公开个人敏感资料、他人隐私或未经许可的课堂原文。课堂笔记建议使用自己的理解和摘要，引用须遵守相关权利。

### 经文高亮

选中正文即可选择红、黄、蓝、紫、粉、绿六色，复制或记笔记；点击已高亮文字可换色或取消。高亮以经文资料指纹、原页/经节锚点与字符位置保存至本机，不同步到公开仓库，换色和移除均只影响所选文字。
