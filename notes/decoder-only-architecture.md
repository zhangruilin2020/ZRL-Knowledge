---
title: Decoder-only 架构：只有解码器的 Transformer
tags: [Algorithm]
createdAt: 2026-03-03
updatedAt: 2026-03-03
---

**Decoder-only 架构**（仅解码器架构）是只保留 Transformer **解码器（Decoder）**堆叠、去掉编码器与交叉注意力的序列建模架构：token 序列经**因果掩码自注意力**与**前馈网络**逐层加工，训练目标是**预测下一个 token**，推理时**自回归**地逐 token 生成。GPT、LLaMA、DeepSeek、Claude、Gemini 等主流 **LLM（大语言模型）**都采用这一架构。

## 从完整 Transformer 到 decoder-only

- **原始 Transformer（2017）**：encoder-decoder 结构，编码器读源序列，解码器靠交叉注意力读取编码器输出，面向机器翻译。
- **只留解码器**：去掉编码器与交叉注意力子层，自注意力的 `K`、`V` 也只来自序列自身。
- **输入输出合一**：不再区分「源序列 / 目标序列」，输入是一条 token 前缀，输出是下一个 token 的概率分布。
- **一句话**：decoder-only = Transformer 解码器**去掉交叉注意力** + **下一 token 预测**目标。

## 模型结构

![Decoder-only 架构：词嵌入经 N 层解码器块（掩码自注意力 + FFN）与 Linear + softmax 预测下一个 token，右侧为因果掩码矩阵](images/decoder-only-architecture/architecture.svg)

**看图要点**：左边是数据流——一条 token 序列 → 词嵌入 + 位置信息 → `N` 层解码器块 → `Linear + softmax` 得到下一个 token 的概率；右边是 4 × 4 因果掩码，下三角可见、上三角屏蔽。

- **输入层**：token 经**词嵌入**映射为向量，再加入**位置信息**（原论文用正弦位置编码，现代模型多用 RoPE 等，见后文演进）。
- **解码器块 × N**：每层只有两个子层——**掩码多头自注意力**与**前馈网络 FFN**，每个子层后接残差连接与 LayerNorm：
  - **掩码自注意力**：每个位置只能看自己和左侧位置，未来位置在 softmax 前置为 `-inf`。
  - **前馈网络**：对每个位置的向量独立做非线性变换，位置之间不交换信息。
  - **没有交叉注意力**：相比原论文的解码器层（3 个子层），每层少了交叉注意力这 1 个子层；去掉后骨架与编码器层相同，区别是**因果掩码**（单向）与**下一 token 预测**目标。
- **输出层**：最后一层每个位置的向量经 `Linear + softmax`，得到词表上「下一个 token」的概率分布。
- **结构极简**：整条序列只有一条通道、一种层，堆叠 `N` 层即可。

一小段经典写法的解码器块示意（Post-Norm，与原始 Transformer 一致）：

```python
import torch
import torch.nn as nn

class DecoderOnlyBlock(nn.Module):
    def __init__(self, d_model=512, n_heads=8, d_ff=2048, dropout=0.1):
        super().__init__()
        self.attn = nn.MultiheadAttention(d_model, n_heads, dropout=dropout, batch_first=True)
        self.ffn = nn.Sequential(nn.Linear(d_model, d_ff), nn.ReLU(), nn.Linear(d_ff, d_model))
        self.norm1 = nn.LayerNorm(d_model)
        self.norm2 = nn.LayerNorm(d_model)
        self.drop = nn.Dropout(dropout)

    def forward(self, x):
        T = x.size(1)
        # 因果掩码：上三角为 True（不允许看未来），下三角与对角线为 False
        causal = torch.triu(torch.ones(T, T, device=x.device, dtype=torch.bool), diagonal=1)
        attn_out, _ = self.attn(x, x, x, attn_mask=causal)  # 掩码自注意力
        x = self.norm1(x + self.drop(attn_out))             # 残差 + LayerNorm
        x = self.norm2(x + self.drop(self.ffn(x)))          # FFN + 残差 + LayerNorm
        return x
```

- **没有编码器**：不需要来自另一条序列的 `K / V`，所有位置共享同一套掩码自注意力。

## 训练：下一 token 预测

- **训练目标**：给定前 `t - 1` 个 token，预测第 `t` 个 token；对序列所有位置计算交叉熵并取平均。
- **因果掩码 + 并行**：整句输入，掩码挡住未来，所有位置**一次前向同时**算出各自的「下一个 token」预测（Teacher Forcing），不需要逐步循环。
- **训练信号更密**：序列里每个位置都是一个训练样本，同样数据量下比只监督被遮位置的掩码语言模型（MLM）利用率更高。
- **任务统一**：问答、翻译、摘要、代码补全都可以写成「给前缀，续写下一个 token」，无需为任务改结构或加任务头。
- **不重复的细节**：loss 公式、标签平滑、优化器等训练细节见 Transformer 架构笔记。

## 推理：自回归生成

1. **起步**：输入起始 token（或提示词前缀）。
2. **前向**：模型输出词表概率分布，按解码策略选出 1 个 token。
3. **追加**：把新 token 拼到输入末尾，再走一遍解码器块，预测下一个。
4. **结束**：生成结束符或达到最大长度时停止。

![KV Cache：Prefill 阶段整段提示词一次前向并把每层 K/V 写入缓存；Decode 阶段每步只喂新 token，用 q 查全部缓存并追加新 K/V](images/decoder-only-architecture/kv-cache.svg)

**看图要点**：上面是 Prefill，整段前缀一次算完，每层把各位置的 `K / V` 写入缓存，同时采样出 `t₄`；下面是 Decode，每步只喂 1 个新 token，`q` 对缓存里全部 `K / V` 做注意力，再把新算的 `k / v` 追加进缓存。

- **只有一份缓存**：没有编码器输出，也就没有交叉注意力那份固定 `K / V`；每层缓存的全是序列自身历史 token 的 `K / V`。
- **Prefill（预填充）**：整段提示词一次前向，每层把所有位置的 `K / V` 写入缓存，同时采样出第一个新 token。
- **Decode（逐 token）**：每步只喂 1 个新 token：每层只算它的 `q`、`k`、`v` → 把 `k / v` 追加进该层缓存 → 用 `q` 与缓存里全部 `K` 做注意力（并对全部 `V` 加权）→ 输出分布 → 采样下一个 token → 循环。
- **无需显式掩码**：decode 时缓存里只有过去和当前 token，天然看不到未来；prefill 与训练仍需因果掩码。
- **复杂度与显存**：不缓存要重算整个前缀，每步约 `O(n²)`；缓存后每步约 `O(n)`。显存随「层数 × KV 头数 × 序列长度 × head_dim」线性增长（GQA / MQA 等优化见现代演进）。
- **与 encoder-decoder 的差别**：后者有两份缓存——交叉注意力的 `K / V` 由编码器输出算一次、固定不变，自注意力的 `K / V` 随生成增长；decoder-only 只剩后者这一份。
- **解码策略**：贪婪、束搜索、温度、Top-k / Top-p 等见 Transformer 架构笔记，不重复。

## 三种架构对比

![三种 Transformer 架构对比：encoder-only（BERT）、encoder-decoder（T5）、decoder-only（GPT）的组成、注意力方向与预训练目标](images/decoder-only-architecture/compare.svg)

**看图要点**：三条路线都从同一种 Transformer 积木出发，区别在**保留哪些部分**（只有编码器 / 编码器 + 解码器 / 只有解码器）与**注意力方向**（双向 / 混合 / 单向）。

| 维度 | Encoder-only（BERT 类） | Encoder-decoder（T5 类） | Decoder-only（GPT 类） |
| --- | --- | --- | --- |
| 组成 | 只有编码器 | 编码器 + 解码器 | 只有解码器 |
| 注意力 | 双向自注意力，看全句 | 编码器双向 + 解码器掩码 + 交叉注意力 | 因果掩码自注意力，只看左侧 |
| 预训练目标 | 掩码语言模型（MLM），填被遮的词 | 去噪 / 序列到序列（span corruption 等） | 下一 token 预测（自回归） |
| 擅长任务 | 理解类：分类、抽取、句向量 | 条件生成类：翻译、摘要 | 通用生成：对话、推理、代码等 |
| 代表模型 | BERT、RoBERTa | T5、BART、原始 Transformer | GPT 系列、LLaMA、DeepSeek、Claude、Gemini |

- **没有谁绝对更强**：encoder-only 在纯理解任务上仍高效；decoder-only 胜在通用性与可扩展性。

## 为什么 decoder-only 成为 LLM 主流

- **目标统一**：下一 token 预测把理解、生成、翻译、问答统一成「续写」，一套权重可做所有任务。
- **结构简单、工程友好**：只有一种层、两个子层，去掉交叉注意力后更容易堆深、做张量 / 流水线并行，大规模训练成本更低。
- **可扩展性（Scaling）**：参数、数据、算力同步放大时 loss 稳定下降；GPT-3 等模型展示的少样本与上下文学习能力，来自规模化后的自回归训练。
- **推理友好**：每步只依赖左侧前缀，KV Cache 复用直接；不需要维护编码器输出与交叉注意力。
- **监督信号密集**：每个位置都贡献 loss，数据利用率高于 MLM。
- **取舍**：单向注意力对纯理解任务不占优，但可通过微调、提示或更强的生成能力弥补。

## 现代演进简述

现代 decoder-only 在经典结构上替换了不少组件，但主干仍是「**掩码自注意力 + FFN 堆叠**」：

| 组件 | 经典做法 | 现代常见做法 | 目的 |
| --- | --- | --- | --- |
| 归一化 | Post-Norm LayerNorm | Pre-Norm → RMSNorm | 训练更稳、更省算力 |
| 位置编码 | 正弦位置编码 | 可学习位置嵌入 → RoPE | 便于长上下文外推 |
| FFN 激活 | ReLU | GELU → SwiGLU | 提升表达与训练效率 |
| 注意力 | MHA（多头） | GQA / MQA（共享 K / V） | 降低 KV Cache 显存与带宽 |
| 稀疏化 | 稠密 FFN | MoE（混合专家） | 总参数变大、单 token 只激活部分专家 |

- **不变的骨架**：因果掩码 + 下一 token 预测 + 自回归生成；具体演进后续笔记再展开。

## 术语速查

| 术语 | 一句话解释 |
| --- | --- |
| Decoder-only | 只保留解码器的 Transformer，GPT 类 LLM 的底座 |
| 因果掩码（Causal Mask） | 屏蔽未来位置，保证每个位置只看自己和左侧 |
| 掩码自注意力（Masked Self-Attention） | 带因果掩码的自注意力，是 decoder-only 唯一的注意力层 |
| 下一 token 预测（Next-token Prediction） | 训练目标：用前 `t - 1` 个 token 预测第 `t` 个 token |
| 自回归（Autoregressive） | 推理时逐个生成 token 并追加到输入末尾 |
| Teacher Forcing | 训练时用真实前缀作为输入，所有位置并行预测 |
| KV Cache | 缓存历史 K / V，推理每步只算新 token |
| LM Head | 输出层 `Linear + softmax`，把隐状态映射为词表概率 |
| Encoder-only | 只有编码器、双向注意力，如 BERT |
| Encoder-decoder | 编码器 + 解码器 + 交叉注意力，如 T5、原始 Transformer |
| GQA / MQA | 分组 / 多查询注意力，多个头共享 K / V |
| MoE（混合专家） | 用路由选择部分 FFN 专家计算，扩大参数量而少增算力 |

> 记忆锚点：**Decoder-only = Transformer 解码器去掉交叉注意力，用因果掩码 + 下一 token 预测把一切任务统一成续写，推理靠自回归 + KV Cache——结构最简，却随规模放大成为 LLM 主流。**
