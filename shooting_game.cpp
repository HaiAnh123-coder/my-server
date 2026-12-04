#include <iostream>
#include <cmath>
#include <cstdlib>
#include <ctime>

const double g = 9.81; // acceleration due to gravity (m/s^2)
const double PI = std::acos(-1.0);

int main() {
    std::srand(static_cast<unsigned>(std::time(nullptr)));
    std::cout << "=== Game Bắn Súng (Console) ===\n";
    // Random target distance between 20 and 100 meters
    double targetDist = 20 + std::rand() % 81; // 20..100
    std::cout << "Mục tiêu nằm ở khoảng " << targetDist << " mét.\n";
    std::cout << "Nhập góc bắn (độ, 0 < góc < 90) và vận tốc ban đầu (m/s, >= 0).\n";
    double angleDeg, v0;
    std::cout << "Góc: ";
    if (!(std::cin >> angleDeg) || angleDeg <= 0.0 || angleDeg >= 90.0) {
        std::cout << "Góc bắn không hợp lệ (cần trong khoảng (0, 90) độ).\n";
        return 1;
    }
    std::cout << "Vận tốc: ";
    if (!(std::cin >> v0) || v0 < 0.0) {
        std::cout << "Vận tốc không hợp lệ (cần >= 0).\n";
        return 1;
    }
    double angleRad = angleDeg * PI / 180.0;
    // Horizontal range formula: R = v0^2 * sin(2*theta) / g
    double range = (v0 * v0) * std::sin(2 * angleRad) / g;
    std::cout << "Bạn bắn được khoảng " << range << " mét.\n";
    double diff = std::abs(range - targetDist);
    if (diff < 5) {
        std::cout << "BẠN ĐẠT ĐIỂM! Trúng mục tiêu!\n";
    } else if (range > targetDist) {
        std::cout << "Bắn quá xa. Bạn đã quá " << diff << " mét so với mục tiêu.\n";
    } else {
        std::cout << "Bắn quá gần. Bạn thiếu " << diff << " mét.\n";
    }
    return 0;
}
