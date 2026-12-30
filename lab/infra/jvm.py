"""작은 실습용 JVM 설정. 최대 힙과 외부 API 계약은 유지한다."""
def command():
    # C1만 사용해 컴파일 부담을 줄인다. 최대 처리량은 별도 부하 검증이 필요하다.
    return ['java','-Xms24m','-Xmx144m','-Xss512k','-XX:+UseSerialGC',
            '-XX:ActiveProcessorCount=2','-XX:TieredStopAtLevel=1',
            '-XX:ReservedCodeCacheSize=40m','-XX:MaxDirectMemorySize=48m',
            '-XX:MinHeapFreeRatio=10','-XX:MaxHeapFreeRatio=25',
            '-XX:-ShrinkHeapInSteps','-jar','/app.jar']
