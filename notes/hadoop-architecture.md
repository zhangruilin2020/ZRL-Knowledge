---
title: Hadoop之整体架构：存储、计算与高可用
tags: [Big Data]
createdAt: 2024-04-15
updatedAt: 2024-04-15
---

**Hadoop 2.x** 是一套**主从式分层架构**：底层 **HDFS** 管存储，中间 **YARN** 管集群资源，上层 **MapReduce** 等计算框架管计算，三层都是「少量主节点 + 大量从节点」。主节点天然是**单点**，靠 **Active / Standby 热备 + ZooKeeper 选主**实现**高可用（HA）**。

## 为什么是「三层 + 主从」架构

- **分层解耦**：存储、资源、计算各管一件事——HDFS 不理解作业，YARN 不关心任务内容，MapReduce 只描述怎么拆算，互相通过协议对接。
- **每层都是主从结构**：主节点管全局（元数据、资源视图、作业调度），从节点干活（存 Block、跑容器、执行任务）。
- **同一批机器**：DataNode 与 NodeManager 通常部署在完全相同的节点上，计算就近读取本地数据，**移动计算比移动数据便宜**。
- **代价是单点**：主节点只有一两个，挂掉整层不可用，所以 2.x 给每个主节点都配了热备并用 ZooKeeper 自动选主。

## 全景架构：三个组件各自的角色

![Hadoop 2.x 全景架构：计算层 MapReduce、资源层 YARN、存储层 HDFS，右侧 ZooKeeper 作为协调层](images/hadoop-architecture/overview.svg)

**看图要点**：Hadoop 自上而下分三层，每层都有自己的主角色和从角色；主节点之间靠热备和 ZooKeeper 协调；ZooKeeper 不存业务数据，只负责选主、故障通知和状态存储。

- **HDFS（存储层）**：NameNode（Active / Standby）管理命名空间与块映射；DataNode 存 Block 并同时向两台 NameNode 汇报；JournalNode 组成 QJM 同步 edits。
- **YARN（资源层）**：ResourceManager 全局调度资源；NodeManager 管理单节点、启停 Container；Container 是 CPU / 内存等资源的封装，任务都跑在里面。
- **MapReduce（计算层）**：JobClient 提交作业；MRAppMaster 是作业的 ApplicationMaster，负责本作业的申请资源、调度任务和跟踪进度；Map / Reduce Task 在 Container 中执行用户函数。
- **三类流**：管理 / 控制流（心跳、汇报、资源申请）走 YARN 协议；元数据流在 Client 与 NameNode 之间；数据流只在 Client / Task 与 DataNode 之间，**NameNode 与 YARN 都不中转数据**。

## 从 MRv1 到 MRv2：为什么拆出 YARN

| 维度 | MRv1（Hadoop 1.x） | MRv2（Hadoop 2.x，跑在 YARN 上） |
| --- | --- | --- |
| 资源管理 | JobTracker 兼任 | ResourceManager + NodeManager |
| 作业调度 | JobTracker 负责 | 每个作业一个 MRAppMaster |
| 单点与瓶颈 | JobTracker 单点，集群一大就成瓶颈 | RM 可 HA；AM 挂了只影响单个作业 |
| 计算框架 | 集群只能跑 MapReduce | 框架可插拔：MR、Tez、Spark、Flink 都能跑 YARN |

- **JobTracker 的负担**：1.x 里它既管全集群资源分配，又管每个作业的任务调度与监控，TaskTracker 也要同时负责资源汇报和任务执行。
- **YARN 的拆法**：把「资源分配」留给全局的 RM，把「作业怎么拆、怎么跑」下放给每作业独立的 AM——资源管理与计算框架解耦，Hadoop 从「MapReduce 专用集群」变成「通用资源平台」。

## 一个 MapReduce 作业的跨组件旅程

![MapReduce 作业流程：Client 向 RM 提交作业，RM 启动 MRAppMaster，AM 申请 Container 并由 NM 启动任务，任务读写 HDFS](images/hadoop-architecture/job-flow.svg)

**看图要点**：提交链路是 Client → RM → AM → NM → Task；AM 是整个作业的「小管家」，向上向 RM 要资源、向下让 NM 起任务；数据读写始终直接落在 HDFS 上，YARN 只调度不转发数据。

1. **Client 提交作业**：把 jar、配置、分片信息写到 HDFS，向 ResourceManager 申请 `applicationId` 并提交作业。
2. **RM 启动 MRAppMaster**：RM 的 ApplicationsManager 选一台 NodeManager，在 Container 中拉起 MRAppMaster——每个作业一个，比 RM 低一层，只管自己的作业。
3. **AM 申请资源**：AM 向 RM 的 Scheduler 申请各 Map / Reduce 任务所需的 Container，请求里带上输入数据所在节点或机架的偏好（数据本地性）。
4. **NM 启动任务**：RM 把 Container 分配给指定节点，AM 通知该 NodeManager 启动 Container，NM 按 CPU / 内存规格拉起 task，task 持续向 AM 心跳汇报进度。
5. **任务读写 HDFS**：Map 任务就近从 DataNode 读 Block，Shuffle 后由 Reduce 计算，结果以 `part` 文件写回 HDFS。
6. **作业完成**：AM 提交输出（OutputCommitter）并向 RM 注销、释放容器，Client 收到成功；任务失败由 AM 重试（Map 输出在本地盘，节点宕机需重跑 Map）。

## 单点在哪：主节点挂了会怎样

| 角色 | 职责 | 挂了会怎样 | 对策 |
| --- | --- | --- | --- |
| NameNode | HDFS 命名空间与块映射 | 整个 HDFS 暂时不可读写，读写全部失败 | Active / Standby 双 NN + QJM，ZKFC 自动切换 |
| ResourceManager | 全局资源分配与 AM 管理 | 不能提交新作业，运行中作业无法申请新资源；恢复后 AM 重新注册继续跑 | Active / Standby 双 RM，ZooKeeper 选主 + 状态恢复 |
| MRAppMaster | 单个作业的调度与进度 | 只影响这一个作业 | YARN 重新启动 AM，作业级重试 |
| SecondaryNameNode | 定期合并 fsimage 与 edits（checkpoint） | 不丢数据，但 checkpoint 停止 | 它不是热备，不能自动接管（1.x 时代方案） |

- **主节点是天然单点**：元数据只有 NN 内存里一份，资源视图只有 RM 一份，HA 的核心都是「实时同步一份备节点 + 自动选主接管」。
- **从节点故障不致命**：DataNode 挂了由其他副本顶替；NodeManager 挂了，上面的 Container 由 RM 重新调度。

## NameNode 高可用：Active / Standby + QJM

- **双 NameNode**：同一 nameservice 下一主一备，Active 对外响应读写；Standby 常驻待命，内存里维护同样的元数据。
- **QJM 同步元数据**：Active 每次命名空间修改都作为 edits 写到 **JournalNode 集群**（通常 3 或 5 个奇数节点），**写多数派即算成功**；Standby 持续从 JournalNode 拉取 edits 并回放，所以备节点一直是「热」的。
- **DataNode 双汇报**：DataNode 同时向两台 NameNode 发心跳和块汇报，切换后新 Active 手里已有完整的块位置。
- **ZKFC 选主**：每个 NameNode 节点上还跑一个 **ZKFC（ZooKeeper Failover Controller）**，负责监控本机 NN 健康，并在 ZooKeeper 中争抢同一个临时节点锁——**抢到锁的 NN 就是 Active**。
- **自动切换流程**：Active 失联 → ZKFC 会话超时、临时节点消失 → Standby 侧 ZKFC 抢到锁 → 把 Standby 提升为 Active，并 fence 旧节点防止脑裂 → Client 通过配置的代理重试到新 Active，只感知到一次短暂重试。
- **手动切换**：未开启自动切换时，可用 `hdfs haadmin -failover` 手动切换主备。

## ResourceManager 高可用

- **双 RM 热备**：Active / Standby 两个 ResourceManager，同一时刻只有一个对外服务；NodeManager 与 AM 通过 RM 集群地址访问，自动路由到 Active。
- **选主与状态存储**：RM 通过 ZooKeeper 选主确定谁是 Active，并把作业、AM、Container 等状态写入 **ZooKeeper 的 RMStateStore**。
- **故障切换**：Active RM 失联后，Standby 被 ZooKeeper 选为新 Active，从状态存储恢复作业与 AM 信息，AM 重新注册后继续申请资源，作业不必重跑。

## ZooKeeper：高可用背后的协调者

- **它是什么**：分布式协调服务，维护一棵内存中的 **znode 树**，节点分持久和临时两种，支持 Watcher 监听变化。
- **会话与临时节点**：客户端与 ZooKeeper 保持**会话**，靠心跳续约；会话超时后，它创建的**临时节点自动删除**——相当于一次可靠的「死亡通知」。
- **抢锁即选主**：多个候选者同时创建同一个临时锁节点，只有一个能成功，成功者即 Active；锁节点随会话消失，Standby 的 Watcher 收到通知后立刻抢锁接管。
- **部署形态**：通常部署 3 或 5 台奇数节点，多数派存活即可服务（3 台容忍 1 台故障）；ZooKeeper 本身故障只影响自动切换，不影响已运行的主节点和已有数据。
- **在 Hadoop 里的三类用途**：**选主**（NameNode 的 ZKFC、ResourceManager）、**故障通知**（Watcher 通知 Standby）、**状态存储**（RMStateStore 保存 RM 状态）。

## 术语速查

| 术语 | 一句话解释 |
| --- | --- |
| Hadoop 2.x | 存储（HDFS）+ 资源（YARN）+ 计算（MapReduce）的三层主从架构 |
| ResourceManager（RM） | YARN 主节点：全局资源调度、管理 AM 生命周期，Active / Standby 热备 |
| NodeManager（NM） | YARN 从节点：单节点资源管理、启停 Container、定期心跳 |
| Container | CPU、内存等资源的动态封装，AM 与 Task 都在其中运行 |
| MRAppMaster（AM） | MapReduce 的 ApplicationMaster，每个作业一个，负责本作业的调度 |
| JournalNode（JN） | QJM 中存放共享 edits 的节点，通常 3 或 5 个 |
| QJM | Quorum Journal Manager，NameNode HA 共享 edits 的写入方案，写多数派成功 |
| ZKFC | ZooKeeper Failover Controller，部署在 NameNode 节点，监控健康并在 ZK 抢锁选主 |
| ZooKeeper | 分布式协调服务，用临时节点、会话、Watcher 支撑选主与故障通知 |
| Fencing | 隔离旧 Active（如 SSH 杀进程），防止脑裂 |
| HA | High Availability，高可用：Active / Standby 热备 + 自动故障切换 |

> 记忆锚点：**Hadoop 2.x = 三层主从：HDFS 存（NameNode / DataNode）、YARN 管资源（RM / NM / Container）、MapReduce 算（AM / Task）；主节点靠 Active / Standby + QJM 同步、ZooKeeper 临时节点抢锁（ZKFC 选主）实现高可用，从节点故障由副本与重调度兜底。**
