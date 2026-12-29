---
title: Temperature 与 Top-p：控制生成随机性的两个旋钮
category: tech.llm
tags: [示例, 采样策略]
mastery: 1
createdAt: 2026-12-24
updatedAt: 2026-12-27
---

**Temperature** 调整概率分布的平滑程度，**Top-p** 截断候选词的累计概率范围。

## 要点

- 温度低（如 0.2）：输出更确定、更保守，适合抽取、分类、代码生成
- 温度高（如 1.0 以上）：输出更多样，适合创意写作、头脑风暴
- Top-p = 0.9：只在累计概率前 90% 的词里采样，动态裁掉长尾
- 实践建议：两个参数**只调其中一个**，不要同时大幅调整

## 调用示例

```python
response = client.chat.completions.create(
    model="gpt-4o",
    temperature=0.2,
    top_p=0.9,
)
```

## 记忆锚点

> 温度管「锋利」，Top-p 管「范围」。
