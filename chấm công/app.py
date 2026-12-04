import base64
import io
from datetime import datetime
from typing import Optional, Tuple

from flask import Flask, jsonify, render_template, request, send_file
from PIL import Image, UnidentifiedImageError

from classifier import ImageClassifier
from face_recognizer import FaceRecognitionSystem
from sheets_sync import AttendanceSheetsManager, LOG_CSV_PATH

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 16 * 1024 * 1024
app.config["TEMPLATES_AUTO_RELOAD"] = True

object_classifier = ImageClassifier()
face_system = FaceRecognitionSystem()
sheets_manager = AttendanceSheetsManager()


def _extract_image_from_request() -> Tuple[Optional[Image.Image], str, Optional[str]]:
    if "image" in request.files and request.files["image"].filename:
        try:
            img = Image.open(request.files["image"].stream)
            img.load()
            return img, "Tải ảnh lên", None
        except (UnidentifiedImageError, OSError):
            return None, "", "File tải lên không phải định dạng ảnh hợp lệ."

    if request.form.get("webcam_image"):
        data_url = request.form["webcam_image"]
        try:
            _, encoded = data_url.split(",", 1) if "," in data_url else ("", data_url)
            img = Image.open(io.BytesIO(base64.b64decode(encoded)))
            img.load()
            return img, "Webcam", None
        except Exception:
            return None, "", "Không thể đọc dữ liệu ảnh chụp từ Webcam."

    return None, "", "Vui lòng chọn ảnh hoặc chụp từ Webcam."

@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/system_time", methods=["GET"])
def api_system_time():
    now = datetime.now()
    weekdays_vi = ["Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ Nhật"]
    return jsonify(
        {
            "iso": now.isoformat(),
            "epoch_ms": int(now.timestamp() * 1000),
            "time": now.strftime("%H:%M:%S"),
            "date": now.strftime("%d/%m/%Y"),
            "weekday": weekdays_vi[now.weekday()],
        }
    )

# ==================== QUẢN LÝ KHUÔN MẶT & DUYỆT NGƯỜI MỚI ====================


@app.route("/api/faces", methods=["GET"])
def api_list_faces():
    return jsonify(
        {
            "faces": face_system.list_registered_faces(),
            "pending_faces": face_system.list_pending_faces(),
        }
    )


@app.route("/api/faces/register", methods=["POST"])
def api_register_face():
    name = request.form.get("name", "").strip()
    role = request.form.get("role", "").strip()
    img, _, err = _extract_image_from_request()
    if err or img is None:
        return jsonify({"error": err}), 400

    try:
        person = face_system.register_face(img, name=name, role=role)
        return jsonify(
            {
                "message": f"Đã thêm & duyệt trực tiếp '{person['name']}'!",
                "person": person,
                "faces": face_system.list_registered_faces(),
                "pending_faces": face_system.list_pending_faces(),
            }
        )
    except ValueError as ve:
        return jsonify({"error": str(ve)}), 400
    except Exception as exc:
        return jsonify({"error": f"Lỗi khi đăng ký khuôn mặt: {exc}"}), 500

@app.route("/api/faces/<person_id>", methods=["DELETE"])
def api_delete_face(person_id: str):
    deleted = face_system.delete_registered_face(person_id)
    if not deleted:
        return jsonify({"error": "Không tìm thấy hồ sơ khuôn mặt cần xóa."}), 404
    return jsonify(
        {
            "message": "Đã xóa hồ sơ nhân sự.",
            "faces": face_system.list_registered_faces(),
        }
    )

@app.route("/api/faces/pending/<pending_id>/approve", methods=["POST"])
def api_approve_pending_face(pending_id: str):
    """API dành cho CON NGƯỜI phê duyệt người mới do máy chủ tự thu thập."""
    payload = request.get_json(silent=True) or request.form
    name = (payload.get("name") or "").strip()
    role = (payload.get("role") or "").strip()
    log_checkin = str(payload.get("log_checkin", "true")).lower() != "false"

    try:
        approval = face_system.approve_pending_face(pending_id=pending_id, name=name, role=role)
        person = approval["approved_person"]
        checkin_event = None

        if log_checkin:
            checkin_event = sheets_manager.record_attendance(
                name=person["name"],
                confidence=100.0,
                action_mode="check_in",
                source=f"Đã duyệt người mới ({approval['source']})",
                custom_timestamp_str=approval["first_seen_timestamp"],
                bypass_cooldown=True,
            )

        return jsonify(
            {
                "message": f"Đã duyệt '{person['name']}' vào hệ thống chính thức"
                + (" và ghi nhận Giờ Check-in!" if log_checkin else "!"),
                "person": person,
                "checkin_event": checkin_event,
                "faces": face_system.list_registered_faces(),
                "pending_faces": face_system.list_pending_faces(),
            }
        )
    except ValueError as ve:
        return jsonify({"error": str(ve)}), 400
    except Exception as exc:
        return jsonify({"error": f"Lỗi khi duyệt khuôn mặt: {exc}"}), 500
