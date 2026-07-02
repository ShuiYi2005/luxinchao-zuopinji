#!/bin/sh
# LabelOps Studio — Docker 核心链路验证脚本
# 用法: sh scripts/verify-flow.sh [base_url]
# 默认 base_url: http://localhost:3000

BASE_URL="${1:-http://localhost:3000}"
PASS=0
FAIL=0

check() {
  local desc="$1" expected="$2" actual="$3"
  if [ "$actual" = "$expected" ]; then
    echo "  ✅ $desc"
    PASS=$((PASS + 1))
  else
    echo "  ❌ $desc (期望 $expected, 实际 $actual)"
    FAIL=$((FAIL + 1))
  fi
}

read_json_field() {
  node -e "const fs=require('fs'); const data=JSON.parse(fs.readFileSync(process.argv[1], 'utf8')); const path=process.argv[2].split('.'); let value=data; for (const key of path) value=Array.isArray(value) ? value[Number(key)] : value?.[key]; process.stdout.write(String(value ?? ''));" "$1" "$2"
}

json_body() {
  node -e "process.stdout.write(JSON.stringify(JSON.parse(process.argv[1])));" "$1"
}

echo "=== LabelOps Studio 核心链路验证 ==="
echo "BASE_URL=$BASE_URL"
echo ""

TMP_DIR=$(mktemp -d)
DATASET_FILE="$TMP_DIR/dataset.json"
IMPORT_FILE="$TMP_DIR/import.json"
TASKS_FILE="$TMP_DIR/tasks.json"
ANNOTATION_FILE="$TMP_DIR/annotation.json"
REVIEW_FILE="$TMP_DIR/review.json"
EXPORT_FILE="$TMP_DIR/export.jsonl"

STAMP=$(date +%s)
DATASET_NAME="verify-$STAMP"

# 1. 检查前端页面
echo "[1/6] 检查前端静态文件..."
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/")
check "前端页面返回 200" "200" "$HTTP_CODE"

# 2. 创建验证数据集
echo "[2/6] 创建验证数据集..."
CREATE_BODY=$(json_body "{\"name\":\"$DATASET_NAME\",\"description\":\"Docker verify flow\"}")
CREATE_CODE=$(curl -s -o "$DATASET_FILE" -w "%{http_code}" -X POST "$BASE_URL/api/datasets" \
  -H "Content-Type: application/json" \
  -H "X-User-Role: admin" \
  -H "X-Username: super_admin" \
  -d "$CREATE_BODY")
check "创建数据集 API 返回 201" "201" "$CREATE_CODE"
DATASET_ID=$(read_json_field "$DATASET_FILE" "id")
echo "      数据集: $DATASET_ID"

# 3. 导入 JSONL 任务
echo "[3/6] 导入 JSONL 任务..."
JSONL_TEXT='{"input":"Docker verify sample","referenceAnswer":"Reference answer","modelAnswer":"Model answer"}'
IMPORT_BODY=$(node -e "process.stdout.write(JSON.stringify({ datasetId: process.argv[1], jsonlText: process.argv[2] }));" "$DATASET_ID" "$JSONL_TEXT")
IMPORT_CODE=$(curl -s -o "$IMPORT_FILE" -w "%{http_code}" -X POST "$BASE_URL/api/tasks/import-jsonl" \
  -H "Content-Type: application/json" \
  -H "X-User-Role: admin" \
  -H "X-Username: super_admin" \
  -d "$IMPORT_BODY")
check "JSONL 导入 API 返回 201" "201" "$IMPORT_CODE"

curl -s "$BASE_URL/api/tasks?datasetId=$DATASET_ID&page=1&pageSize=1" -o "$TASKS_FILE"
TASK_ID=$(read_json_field "$TASKS_FILE" "tasks.0.id")
echo "      任务: $TASK_ID"

# 4. 标注流程
echo "[4/6] 检查标注 API..."
ANN_CODE=$(curl -s -o "$ANNOTATION_FILE" -w "%{http_code}" -X POST "$BASE_URL/api/annotations" \
  -H "Content-Type: application/json" \
  -H "X-User-Role: annotator" \
  -H "X-Username: linzhou" \
  -d "{\"taskId\":\"$TASK_ID\",\"score\":1,\"comment\":\"验证标注\"}")
check "标注 API 返回 201" "201" "$ANN_CODE"

# 5. 复审流程
echo "[5/6] 检查复审 API..."
REV_CODE=$(curl -s -o "$REVIEW_FILE" -w "%{http_code}" -X POST "$BASE_URL/api/reviews" \
  -H "Content-Type: application/json" \
  -H "X-User-Role: reviewer" \
  -H "X-Username: shenlan" \
  -d "{\"taskId\":\"$TASK_ID\",\"decision\":\"approve\",\"comment\":\"验证复审\"}")
check "复审 API 返回 201" "201" "$REV_CODE"

# 6. 导出（admin only）
echo "[6/6] 检查导出 API..."
EXP_CODE=$(curl -s -o "$EXPORT_FILE" -w "%{http_code}" \
  -H "X-User-Role: admin" -H "X-Username: super_admin" \
  "$BASE_URL/api/exports/reviewed-jsonl?datasetId=$DATASET_ID")
check "导出 API 返回 200" "200" "$EXP_CODE"

rm -rf "$TMP_DIR"

echo ""
echo "=== 结果: $PASS 通过, $FAIL 失败 ==="
exit $FAIL
