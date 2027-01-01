# HOONVERSE PC 로컬 이미지 생성 (Windows)

훈버스 웹 화면에서 프롬프트와 참고 이미지를 입력하되, 실제 이미지 추론은 같은 PC의 127.0.0.1:7860 로컬 서버가 처리합니다. WebGPU, Colab, Cloudflare 터널은 사용하지 않습니다.

## 준비
- Windows 10/11 64-bit
- Python 3.10 또는 3.11
- 저장 공간 여유 권장 10GB 이상
- GTX 700~800 시리즈는 세부 모델에 따라 최신 CUDA가 지원되지 않을 수 있습니다. 안정성을 위해 기본값은 CPU 실행입니다. 따라서 이미지 생성이 매우 느릴 수 있습니다.
- 모델 파일은 첫 실행 때 Hugging Face에서 내려받습니다. 이후 추론은 로컬 PC에서 수행합니다.

## 설치
1. Python을 설치하고 설치 화면에서 PATH 추가를 선택합니다.
2. 저장소를 PC에 내려받아 image-server 폴더로 이동합니다.
3. PowerShell에서 아래 명령을 한 번 실행합니다.

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
```

4. CPU 안정 모드로 서버를 실행합니다.

```powershell
$env:HOONVERSE_FORCE_CPU="1"
python -m uvicorn main:app --host 127.0.0.1 --port 7860
```

5. 브라우저에서 http://127.0.0.1:7860/health 를 열어 status: ok가 나오는지 확인합니다.
6. 훈버스 AI 이미지 스튜디오에서 내 기기에서 실행을 선택하고 로컬 서버 연결 확인을 누릅니다.

## 보안 및 비용
- 서버는 127.0.0.1에만 바인딩합니다. 공유기나 외부 네트워크에 공개하지 마세요.
- 로컬 루프백 요청에만 API 키 인증을 생략합니다. 원격 요청은 API 키 없이는 거부됩니다.
- Firebase 로그인은 훈버스 계정 기능을 위해 여전히 온라인 인증을 사용합니다. 로컬 이미지 생성이 Firebase 로그인을 대체하지는 않습니다.
- 별도 유료 GPU나 유료 API를 사용하지 않습니다.
- CPU 실행은 구형 GPU에서 안전한 기본값이며, 빠른 속도를 보장하지 않습니다.
