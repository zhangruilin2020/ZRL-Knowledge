---
title: MoE 混合专家：稀疏激活与负载均衡
tags: [Algorithm]
createdAt: 2026-06-26
updatedAt: 2026-06-26
---

**MoE（Mixture of Experts，混合专家）** 把 Transformer 里的 **FFN（前馈网络）** 换成多个并行的「专家」FFN，再用一个轻量的 **Router（路由器）** 为每个 token 只挑少数几个专家计算并加权求和。这样**总参数量**可以成倍放大，而**每个 token 实际用到的激活参数与计算量**基本不变——用稀疏激活换模型容量。

## 为什么需要 MoE

- **稠密模型的瓶颈**：参数量、训练算力、推理算力绑在一起——想把模型做大（容量更大），每个 token 的计算量就跟着涨。
- **MoE 的解耦**：总参数 = 很多专家的参数之和；每 token 计算 = 只算被选中的少数专家。**总参数（容量）**与**激活参数（算力）**被拆成两个独立的旋钮。
- **直觉**：不同 token / 不同领域的知识交给不同专家处理，模型容量更大，但每次只激活一小部分。
- **和注意力变体的关系**：MQA / GQA / MLA 省的是 **KV Cache 与注意力计算**；MoE 改的是 **FFN 层**，两者正交、可以叠加（如 DeepSeek-V3 = MLA + DeepSeekMoE）。

## MoE 层结构

![MoE 层：token 隐状态经 Router 打分，top-k 选出少数专家 FFN 并行计算，再按 gate 权重加权求和](images/moe/moe-layer.svg)

**看图要点**：左边是输入 token 的隐状态 `h`，先过 Router 得到各专家的打分，只保留 top-k（图中 k = 2）；被选中的专家各自做一次 FFN，输出按 gate 权重加权求和；其余专家这次不参与计算。

- **Router（路由器 / Gate）**：通常就是一个轻量线性层 `W_r`，对每个 token 输出 `N` 个专家的打分，再经 softmax 得到 gate 权重。
- **Top-k 选择**：每个 token 只保留分数最高的 `k` 个专家（常见 `k = 1` 或 `2`；DeepSeek-V3 是 `k = 8` 路由专家 + 1 个共享专家）。
- **专家（Expert）**：每个专家就是一个普通的 FFN（两层全连接 + 激活），参数互不共享。
- **加权求和**：`y = Σ_{i∈TopK} g_i · E_i(h)`，其中 `g_i` 是归一化后的 gate 权重；没被选中的专家不参与计算，梯度也不回传。
- **放在哪**：通常把部分或全部 Transformer 层的 FFN 换成 MoE，注意力层仍是所有 token 共享的，和 MoE 无关。
- **和稠密 FFN 的区别**：稠密 FFN 每个 token 都过同一个网络；MoE 每个 token 走不同的少数专家。

## 稠密 FFN vs MoE

![稠密 FFN 与 MoE 对比：稠密 FFN 所有 token 共用 1 份 FFN；MoE 8 个专家、top-2 路由，总参数是 8 份专家之和，每 token 只激活 2 份](images/moe/dense-vs-moe.svg)

**看图要点**：左边稠密 FFN 只有 1 个 FFN，所有 token 都走它；右边 8 个专家、top-2 路由，每个 token 只激活 2 个专家——总参数变 8 倍，每 token 计算量只算 2 份。

| 维度 | 稠密 FFN | MoE（8 专家，top-2） |
| --- | --- | --- |
| 总参数 | 1 份 FFN | 8 份专家之和 |
| 每 token 激活参数 | 全部 | 2 份（约 25%） |
| 每 token 计算量 | 全部 | 2 份 |
| 显存占用 | 全部参数 | 全部专家都要装进显存 |
| 容量 | 受限 | 大得多 |

- **省计算不省显存**：所有专家的参数都要加载进显存；MoE 省的是每 token 的 FLOPs 与训练算力，不是显存。
- **例子**：Mixtral 8x7B 总参数 46.7B，每 token 激活约 12.9B；DeepSeek-V3 总参数 671B，每 token 激活 37B。
- **推理特点**：batch 大时各专家都能分到 token，利用率高；batch 小时可能很多专家闲置，反而不划算。

## 训练 MoE 的关键问题

- **负载均衡（Load Balancing）**：router 很容易塌缩——总把 token 分给少数几个专家，其他专家练不到。常见做法：
  - **辅助损失（aux loss）**：惩罚专家负载不均，Switch Transformer / GShard 用的就是小系数辅助损失；
  - **容量因子（Capacity Factor）**：给每个专家设 token 上限，超出就丢弃（token dropping）；
  - **无辅助损失方案**：DeepSeek-V3 用可学习的 expert bias 调整 top-k 选择，尽量不靠 aux loss 干扰语言建模。
- **专家并行（Expert Parallelism）**：专家分到不同 GPU 上，token 要经 **all-to-all** 通信送到对应专家再送回来，通信是主要开销。
- **路由的稳定性**：router 打分要平滑、top-k 选择要稳定；常见做法是 softmax 归一化、加噪声探索、训练时用较小辅助损失。
- **共享专家**：DeepSeekMoE 让所有 token 都过 1–2 个共享专家（不参与路由），把通用知识从路由专家里解耦出来；同时把专家切得更细（fine-grained expert）。

## 现代 MoE 的改进

- **细粒度专家**：专家数量更多、每个专家更小，组合更灵活（DeepSeekMoE）。
- **共享专家**：通用知识固定走共享专家，路由专家专注差异化知识（DeepSeekMoE、DeepSeek-V3）。
- **无辅助损失负载均衡**：DeepSeek-V3 用 expert bias 代替较大的 aux loss，只保留很小的序列级平衡损失。
- **与注意力压缩叠加**：DeepSeek-V3 = MLA（注意力）+ DeepSeekMoE（FFN）；Mixtral 8x7B / 8x22B 采用 top-2 路由；Qwen-MoE 等也采用 MoE FFN。
- **趋势**：头部开源模型越来越多用 MoE，用较少的激活参数拿到更大的总容量。

## 工程取舍与选型

- **优点**：总容量大、每 token 计算便宜、训练性价比高；同等激活参数与计算下，效果通常优于稠密模型。
- **代价**：显存占用大（全部专家都要存）、专家并行通信复杂、路由与负载均衡难调、小 batch 推理专家利用率低。
- **适用**：大规模预训练、大 batch 推理；显存受限或单机小规模场景，稠密模型更简单。
- **一句话**：MoE 用「稀疏激活」把模型容量和计算量解耦——容量按总参数算，成本按激活参数算。

## 术语速查

| 术语 | 一句话解释 |
| --- | --- |
| MoE（Mixture of Experts） | 混合专家，用多个专家 FFN + Router 的稀疏层 |
| Router / Gate | 路由器，给每个 token 打分并选 top-k 专家 |
| Expert | 专家，一个普通 FFN，参数互不共享 |
| Top-k 路由 | 每个 token 只选分数最高的 k 个专家 |
| 稀疏激活 | 每次只算少数专家，其余专家不参与 |
| 激活参数 | 每个 token 实际用到的参数量 |
| 负载均衡损失（aux loss） | 惩罚专家负载不均的辅助损失 |
| 容量因子（Capacity Factor） | 每个专家能接收的 token 上限，超出丢弃 |
| Token Dropping | 专家容量满后丢弃多余 token |
| 共享专家（Shared Expert） | 所有 token 都经过、不参与路由的专家 |
| 细粒度专家 | 数量更多、维度更小的专家划分方式 |
| 专家并行（EP） | 把专家分到不同 GPU，靠 all-to-all 通信 |

> 记忆锚点：**MoE = 多个专家 FFN + 一个 Router，每个 token 只激活 top-k 个专家：总参数（容量）按专家数放大，每 token 计算（激活参数）只算被选中的那几份——省计算不省显存，难点在负载均衡与通信。**
