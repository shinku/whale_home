"use client";

import {
  EditOutlined,
  HolderOutlined,
  PlusOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import {
  Button,
  Checkbox,
  Empty,
  Form,
  Image,
  Input,
  Modal,
  Select,
  Space,
  Spin,
  Tag,
  Table,
  Typography,
  Upload,
  message,
  type TableColumnsType,
} from "antd";
import { useCallback, useEffect, useState } from "react";
import { useAdminUser } from "../../components/AdminUserProvider";
import { doRequest } from "../../utils/request";
import {
  BANNER_TYPE_OPTIONS,
  parseBannerTypes,
  serializeBannerTypes,
  type TBannerType,
} from "../types";
import { BANNER_SORT_TYPE, moveBanner, sortBannersByType } from "../sort";

interface Banner {
  id: string;
  banner_image: string;
  action: string;
  status: string;
  lane: string;
  content: string;
  desc: string;
  name: string;
  type: string;
  iconIndex?: number;
  innerPageIndex?: number;
  bannerIndex?: number;
}

interface BannerFormData {
  banner_image: string | File;
  action: string;
  status: string;
  lane: string;
  content: string;
  desc: string;
  name: string;
  type: TBannerType[];
}

const createEmptyFormData = (): BannerFormData => ({
  banner_image: "",
  action: "link",
  status: "active",
  lane: "whale",
  content: "http://",
  desc: "",
  name: "",
  type: ["normal"],
});

const actionOptions = [
  { label: "链接", value: "link" },
  { label: "小程序内页", value: "miniprogram" },
];

const statusOptions = [
  { label: "生效", value: "active" },
  { label: "失效", value: "deactive" },
];

const typeTagColors: Record<TBannerType, string> = {
  normal: "blue",
  icon: "purple",
  innerpage: "green",
};

const BannerTypeTags = ({ value }: { value: string }) => (
  <div className="flex flex-wrap gap-1">
    {parseBannerTypes(value).map((type) => (
      <Tag key={type} color={typeTagColors[type]}>
        {BANNER_TYPE_OPTIONS.find((option) => option.value === type)?.label ||
          type}
      </Tag>
    ))}
  </div>
);

export default function BannerPage() {
  const { openid } = useAdminUser();
  const [banners, setBanners] = useState<Banner[]>([]);
  const [statusFilter, setStatusFilter] = useState<"active" | "deactive">(
    "active",
  );
  const [typeFilter, setTypeFilter] = useState<TBannerType | "">("");
  const [sorting, setSorting] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [formData, setFormData] = useState<BannerFormData>(createEmptyFormData);
  const [messageApi, contextHolder] = message.useMessage();

  const fetchBanners = useCallback(async () => {
    setLoading(true);
    try {
      const query = new URLSearchParams({
        lane: "whale",
        status: statusFilter,
      });
      if (typeFilter) query.set("type", typeFilter);
      const res = await doRequest(
        `/api/admin/banner?${query.toString()}`,
        {},
        openid,
      );
      const data = res.data.list;
      setBanners(sortBannersByType(data, typeFilter));
    } catch (error) {
      console.error("获取banner列表失败", error);
    } finally {
      setLoading(false);
    }
  }, [openid, statusFilter, typeFilter]);

  useEffect(() => {
    void fetchBanners();
  }, [fetchBanners]);

  const persistBannerSort = async (nextBanners: Banner[]) => {
    if (!typeFilter || sorting) return;

    const previousBanners = banners;
    setBanners(nextBanners);
    setSorting(true);
    try {
      const sort = nextBanners.map((banner, index) => ({
        id: Number(banner.id),
        index,
      }));
      const response = await doRequest(
        "/api/admin/banner/sort",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: BANNER_SORT_TYPE[typeFilter],
            sort,
          }),
        },
        openid,
      );
      if (response.status !== 200) {
        throw new Error(response.message || "更新排序失败");
      }
    } catch (error) {
      setBanners(previousBanners);
      messageApi.error(error instanceof Error ? error.message : "更新排序失败");
    } finally {
      setSorting(false);
    }
  };

  const handleSubmit = async () => {
    if (!formData.banner_image) {
      messageApi.warning("请上传图片");
      return;
    }
    if (!formData.name) {
      messageApi.warning("请填写运营名称");
      return;
    }
    if (!formData.content) {
      messageApi.warning("请填写banner内容");
      return;
    }
    if (formData.type.length === 0) {
      messageApi.warning("请至少选择一个类型");
      return;
    }

    setSubmitting(true);
    try {
      let bannerImageUrl = formData.banner_image;

      if (formData.banner_image instanceof File) {
        const uploadFormData = new FormData();
        uploadFormData.append("file", formData.banner_image);
        const uploadRes = await doRequest(
          "/api/admin/file_upload",
          {
            method: "POST",
            body: uploadFormData,
          },
          openid,
        );

        bannerImageUrl = uploadRes.data;
      }

      const payload = {
        ...formData,
        type: serializeBannerTypes(formData.type),
        banner_image: bannerImageUrl,
        action: `${formData.action || "link"}::${formData.content}`,
      };

      const res = await doRequest(
        "/api/admin/banner",
        {
          method: editingId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            editingId ? { ...payload, id: editingId } : payload,
          ),
        },
        openid,
      );

      if (res.status === 200) {
        setShowForm(false);
        fetchBanners();
      }
    } catch (error) {
      console.error("操作失败", error);
      messageApi.error("操作失败");
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = (banner: Banner) => {
    setEditingId(banner.id);
    setPreviewImage(banner.banner_image);
    const [action, content] = banner.action.split("::");
    setFormData({
      banner_image: banner.banner_image,
      action: action,
      status: banner.status,
      lane: banner.lane,
      content: content,
      desc: banner.desc || "",
      name: banner.name,
      type: parseBannerTypes(banner.type),
    });
    setShowForm(true);
  };

  const openCreateForm = () => {
    setEditingId(null);
    setPreviewImage(null);
    setFormData(createEmptyFormData());
    setShowForm(true);
  };

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const bannerColumns: TableColumnsType<Banner> = [
    ...(typeFilter
      ? [
          {
            key: "sort",
            width: 36,
            render: () => (
              <HolderOutlined className="cursor-grab text-gray-400" />
            ),
          },
        ]
      : []),
    {
      title: "图片",
      dataIndex: "banner_image",
      key: "banner_image",
      width: 120,
      render: (src: string, banner) => (
        <Image
          src={src}
          alt={banner.name || "Banner Image"}
          width={96}
          height={54}
          draggable={false}
          className="cursor-zoom-in rounded-md object-cover"
          preview={{ mask: "点击预览" }}
        />
      ),
    },
    {
      title: "名称",
      dataIndex: "name",
      key: "name",
      width: 150,
    },
    {
      title: "描述",
      dataIndex: "desc",
      key: "desc",
      ellipsis: true,
      render: (desc?: string) => desc || "-",
    },
    {
      title: "类型",
      dataIndex: "type",
      key: "type",
      width: 160,
      render: (type: string) => <BannerTypeTags value={type} />,
    },
    {
      title: "状态",
      dataIndex: "status",
      key: "status",
      width: 90,
      render: (status: string) => (
        <Tag color={status === "active" ? "green" : "red"}>{status}</Tag>
      ),
    },
    {
      title: "内容",
      dataIndex: "action",
      key: "action",
      width: 260,
      ellipsis: true,
      render: (action: string) => action.split("::")[1] || "-",
    },
    {
      title: "操作",
      key: "actions",
      width: 90,
      fixed: "right",
      render: (_, banner) => (
        <Button
          type="link"
          size="small"
          icon={<EditOutlined />}
          onClick={() => handleEdit(banner)}
        >
          编辑
        </Button>
      ),
    },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      {contextHolder}

      <div className="sticky top-0 z-20 mb-4 flex shrink-0 items-center justify-between bg-white pb-2">
        <Typography.Title level={3} style={{ margin: 0 }}>
          Banner管理
        </Typography.Title>
        <div className="flex items-center gap-2">
          <Select
            size="small"
            value={statusFilter}
            options={statusOptions}
            className="w-24"
            aria-label="筛选Banner状态"
            onChange={(value) =>
              setStatusFilter(value as "active" | "deactive")
            }
          />
          <Select
            size="small"
            allowClear
            value={typeFilter || undefined}
            options={[...BANNER_TYPE_OPTIONS]}
            placeholder="搜索类型"
            className="w-28"
            aria-label="按类型搜索Banner"
            onClear={() => setTypeFilter("")}
            onChange={(value) =>
              setTypeFilter((value || "") as TBannerType | "")
            }
          />
          {typeFilter && banners.length > 0 ? (
            <span className="text-xs whitespace-nowrap text-gray-400">
              支持拖拽排序
            </span>
          ) : null}
          <Button
            className="font-[400] !text-black"
            type="primary"
            icon={<PlusOutlined />}
            onClick={openCreateForm}
            size="small"
          >
            新增Banner
          </Button>
        </div>
      </div>

      <Modal
        open={showForm}
        title={editingId ? "编辑Banner" : "新增Banner"}
        onCancel={() => setShowForm(false)}
        footer={null}
        maskClosable={false}
        width={480}
      >
        <Form layout="vertical" onFinish={handleSubmit}>
          <Form.Item label="图片">
            <Space direction="vertical" size={8} style={{ width: "100%" }}>
              {previewImage && (
                <Image
                  src={previewImage}
                  alt="Banner Preview"
                  width={80}
                  height={45}
                  style={{ objectFit: "cover", borderRadius: 8 }}
                />
              )}
              <Upload
                accept="image/*"
                maxCount={1}
                showUploadList={false}
                beforeUpload={(file) => {
                  setPreviewImage(URL.createObjectURL(file));
                  setFormData((prev) => ({ ...prev, banner_image: file }));
                  // 返回 false 阻止自动上传，保存时再统一上传
                  return false;
                }}
              >
                <Button icon={<UploadOutlined />}>选择图片</Button>
              </Upload>
              {!formData.banner_image && (
                <Typography.Text type="secondary">未上传图片</Typography.Text>
              )}
            </Space>
          </Form.Item>

          <Form.Item label="名称">
            <Input
              name="name"
              value={formData.name}
              onChange={handleInputChange}
              placeholder="请输入运营名称"
            />
          </Form.Item>

          <Form.Item label="描述">
            <Input.TextArea
              name="desc"
              value={formData.desc}
              onChange={handleInputChange}
              placeholder="请输入Banner描述"
              autoSize={{ minRows: 2, maxRows: 4 }}
            />
          </Form.Item>

          <Form.Item label="类型（可多选）">
            <Checkbox.Group
              options={[...BANNER_TYPE_OPTIONS]}
              value={formData.type}
              onChange={(values) =>
                setFormData((prev) => ({
                  ...prev,
                  type: values.map(String) as TBannerType[],
                }))
              }
            />
          </Form.Item>

          <Form.Item label="Action">
            <Select
              value={formData.action}
              options={actionOptions}
              onChange={(value) =>
                setFormData((prev) => ({ ...prev, action: value }))
              }
            />
          </Form.Item>

          <Form.Item label="状态">
            <Select
              value={formData.status}
              options={statusOptions}
              onChange={(value) =>
                setFormData((prev) => ({ ...prev, status: value }))
              }
            />
          </Form.Item>

          <Form.Item label="内容">
            <Input
              name="content"
              value={formData.content}
              onChange={handleInputChange}
              placeholder="请输入Banner内容"
            />
          </Form.Item>

          <div className="flex gap-3 pt-2">
            <Button type="primary" htmlType="submit" loading={submitting} block>
              保存
            </Button>
            <Button block onClick={() => setShowForm(false)}>
              取消
            </Button>
          </div>
        </Form>
      </Modal>

      <div className="mt-4 max-h-[85%] min-h-0 flex-1 overflow-y-auto p-1">
        <Spin spinning={loading || sorting}>
          {banners.length === 0 && !loading ? (
            <Empty description="暂无Banner数据" />
          ) : (
            <Table<Banner>
              rowKey="id"
              size="small"
              columns={bannerColumns}
              dataSource={banners}
              pagination={false}
              scroll={{ x: "max-content" }}
              locale={{ emptyText: "暂无Banner数据" }}
              onRow={(banner) => ({
                draggable: Boolean(typeFilter) && !sorting,
                className: typeFilter ? "cursor-grab" : undefined,
                onDragStart: (event) => {
                  if (!typeFilter || sorting) return;
                  const id = String(banner.id);
                  setDraggingId(id);
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", id);
                },
                onDragOver: (event) => {
                  if (!typeFilter || sorting || !draggingId) return;
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "move";
                },
                onDrop: (event) => {
                  if (!typeFilter || sorting) return;
                  event.preventDefault();
                  const dragId =
                    draggingId || event.dataTransfer.getData("text/plain");
                  if (!dragId || dragId === String(banner.id)) {
                    setDraggingId(null);
                    return;
                  }
                  const rect = event.currentTarget.getBoundingClientRect();
                  const after = event.clientY > rect.top + rect.height / 2;
                  const next = moveBanner(
                    banners,
                    dragId,
                    String(banner.id),
                    after,
                  );
                  setDraggingId(null);
                  void persistBannerSort(next);
                },
                onDragEnd: () => setDraggingId(null),
              })}
            />
          )}
        </Spin>
      </div>
    </div>
  );
}
